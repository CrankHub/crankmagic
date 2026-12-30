/* PLAY IN THE CLOUD: THE BOARD (M5; the handoff's README, "Wireframes v2"; two views since ROB-673, Focus and 3D).
 *
 * While a table's game is on, the lobby (crankmagic-table.js) hands the page to this board. It holds one
 * WebSocket to the table (/api/tables/<id>/connect) and draws whatever view the room last sent: that seat's own
 * projection, never another's (game/room/room.mjs, view), and the decision it is being asked, if any. What a
 * person does goes back as the §12.1 action envelope -- {actionId, revision, kind:"answer", choiceId, ...} --
 * and the room answers with a receipt, a fresh view for everyone, or a refusal carrying the view to redraw.
 *
 * THE GAME FILLS THE WINDOW (the handoff: "the play surface is 100% of the window"). The app's rail is under it and
 * comes back from ☰; the right panel (Panel ▸) and the Coach slide OVER the surface and never narrow it.
 *
 *   the strip     one 48px line: ☰ · Turn · the step as a brass chip · n / 7 ▾ · Next · the pass (Next step · Resolve … · Pass · Draw card) · Skip to end ·
 *                 Table | Focus | Full screen · History ▾ · Tools ▾ · Panel ▸
 *   the playmat   ONE component at four sizes (mat()): Battlefield over Lands on the left; Command over Library and
 *                 Exile over Graveyard as card-shaped frames on the right; in Focus the History band between the two
 *                 pairs; the header carries name · vitals · commander · the step ribbon on your own board
 *   Focus and 3D   ONE HUD (Rob, 2026-10-28): the same header, turn box, action pop-up, Camera and Table menus, drawers and hand in both;
 *                 only the stage differs. 3D is the Babylon canvas under DOM boards; Focus is the same engine without the canvas
 *                 (CrankStage.flatGeometry), every board set by one matrix, so the 3D view's zoom (the wheel, Camera's slider) and pan (a
 *                 drag) move them too. The drawers lie over the stage and the hand and move neither.
 *   Focus view    the seat looked at, at the size the person set by its edges (Standard) or filling the screen (Max; ROB-697), under the others
 *                 (boards of their own with their names above, in a row across the top; a double click on one, or its tile in the Boards module,
 *                 looks at it, and pressed again in the module the focus is given back) and over the hand; Commander and Exile, Library and Graveyard card-sized with the History between them.
 *                 The game always fits the window: nothing scrolls, the boards shrink (AGENTS.md)
 *   The hand      its tab puts the hand away and shows it
 *   Both          the quick action tab under a card of yours (Tap, Cast, Play, Undo), the card pop-up at 320px, and the right button held on a board
 *                 to peek: over it, then in, and back when let go
 *   Skip to end   passes priority for you through the rest of this turn, and stops the moment anything is on the
 *                 stack or the room asks you something else. On another player's turn, Yield until my turn sends the room's
 *                 policy (ROB-28, ROB-733): it lasts until your own turn, stops for an attack on you, something of yours
 *                 targeted or a spell you could answer, required choices remain yours, and the view acknowledges Start
 *                 and Stop. The control explains its scope. (A match launched before: Yield this turn, that one turn, everything.)
 *   vitals        a pill per seat (life, poison, a bar per commander toward 21); any pill opens Table vitals
 *   Show hand     ✋ or Space: the hand fanned over a dimmed board to contemplate; a card chosen (a click, or its
 *                 number) is held up with what it can do; Enter does it, Escape puts it back
 *   Card zoom     a card under the pointer is shown large at the center of the screen (Focus); in Full
 *                 screen it fills the right column; a long press or a right click opens it with what it can do
 *   card size     the app's slider, in Tools; ⌘/Ctrl + and − step it
 *   Coach         a chat panel sliding over the right edge (in Full screen, the side column's lower half):
 *                 suggested prompts, a composer, turn dividers. The shell only, as the handoff says: its reply says it
 *                 is not switched on yet.
 *   History       the table's history (game/room/history.mjs: public lines, the same for everyone), newest first:
 *                 a drop-down from the strip with a filter (a press outside closes it), the band on the Focus mat,
 *                 a column in Full screen; a clock opens it wherever it is offered
 *   Over          who won, or that it was ended early; Back to the table; and Download the record (M8b)
 *   Away          leaving the table page does not leave the game (Rob, 2026-09-30, item 19): the board keeps its socket
 *                 and the room's last view, the rail says "Game on · Turn n · Return" on every other page, and Play
 *                 opens straight onto it. The socket stays open through the game's end -- a table takes no new socket
 *                 once its game is over, and the ended game's views still arrive -- until Back to the table closes it
 *
 * Views arrive in order with the controller's revision; an older one is ignored. A dropped socket is reopened,
 * backing off to ten seconds, and the room sends the view again the moment it is back.
 *
 * PHONES (the handoff's "Play on phones"): Focus only. A 52px icon rail (✋ with the hand's count, History, Coach,
 * Settings), your board full-bleed, a 112px seat strip (life in bold; tap to look at a board, ‹ › to go round), and
 * a pill on top: turn, step, Next, Pass, or "Viewing Maya · My board". The game surface is landscape only, with no
 * screen asking to turn the phone: held upright, the surface is turned a quarter itself. When the room asks you
 * something, the board snaps back to yours.
 */
/* TURNS THAT WENT BY (Rob, 2026-10-01). With the AI seats playing at once and a step with nothing to do passing by
   itself, a person's land drop can be followed, with no click of theirs, by the rest of their turn and every other
   player's -- and the next thing on their board is Draw a card again. The game was right (one draw and one land a
   turn, CR 504.1 and 305.2); the board did not say that three turns had gone by. When a view arrives whole turns
   after the last one this seat saw, these are those turns, from the table's public history: each turn's own line
   ("Turn 2 · Maya") and what happened in it, the steps that passed by themselves left out. Null when no whole turn
   went by -- a game with other people in it is seen as it is played. */
globalThis.CrankBoard = Object.seal({
  /** The callouts a new view earns against the last (crankmagic-board.js, calloutsFor); set once the board is loaded. */
  calloutsFor: null,
  /** What waits to be called out once a view's callouts come (crankmagic-board.js, queueCallouts); set likewise. */
  queueCallouts: null,
  /** Shared lobby countdown treatment; the lobby owns its timer and existing sound. */
  countdown(host, number) {
    if (!host) return;
    host.querySelector('.cm-countdown-callout')?.remove();
    host.classList.toggle('cm-countdown-active', number !== null);
    if (number === null) return;
    const el = document.createElement('strong'); el.className = 'cm-countdown-callout';
    el.setAttribute('role', 'status'); el.textContent = String(number); host.append(el);
  },
  /** Whether a view is a later one of the same game: its revision moved -- or, between two slices of the AI seats' turns, when
      nobody is asked and the revision stands still (cloud/game-room.mjs, SLICE_STEPS), it says something new has happened.
      The same view sent again (someone reconnected) is not. */
  movedOn(was, next) {
    if (!was || !next || was.matchId !== next.matchId) return false;
    if (next.revision !== was.revision) return next.revision > was.revision;
    const last = (v) => Math.max(-1, ...(v.events || []).map((x) => Number(String(x.eventId).slice("event:".length))));
    return was.continuing === true && last(next) > last(was);
  },
  turnsWentBy(was, next) {
    if (!was || !next || was.matchId !== next.matchId || !was.state || !next.state) return null;
    const from = was.state.turn, to = next.state.turn;
    if (!(to - from >= 2)) return null;
    const turns = [];
    for (let turn = from + 1; turn < to; turn += 1) {
      const lines = (next.history || []).filter((l) => l.turn === turn);
      const head = lines.find((l) => l.mark === "turn");
      const said = lines.filter((l) => !l.mark && l.text).map((l) => l.text);
      turns.push({turn, head: head ? head.text : `Turn ${turn}`, lines: said});
    }
    return {from: from + 1, to: to - 1, now: to, turns};
  },
});
(globalThis.CrankFeatures ||= []).push(function (C) {
  const {esc: e, actions, PLAY_WORDS: W} = C;
  /* The app's button, which can also be off: a choice the room would refuse is not offered. */
  const b = (label, action, data = {}, primary = false, {disabled = false, ...rest} = {}) => {
    const html = C.button(label, action, data, primary, rest);
    return disabled ? html.replace("<button ", "<button disabled ") : html;
  };
  /* An icon button: the glyph shown, the words for a reader. */
  const ib = (glyph, action, label, data = {}, {cls = "compact", disabled = false, pressed = null, expanded = null} = {}) =>
    `<button type="button" class="v-button ${cls}" data-action="${e(action)}" ${Object.entries(data).map(([k, v]) => `data-${k}="${e(v)}"`).join(" ")} aria-label="${e(label)}" title="${e(label)}"${pressed === null ? "" : ` aria-pressed="${pressed}"`}${expanded === null ? "" : ` aria-expanded="${expanded}"`}${disabled ? " disabled" : ""}>${glyph}</button>`;
  /* A button that opens a menu says whether it is open (WCAG 4.1.2). */
  const opens = (html, open) => html.replace("<button ", `<button aria-expanded="${!!open}" `);
  /* THE TWO GLYPHS, each drawn once and used in every place (Rob, 2026-09-30). The history is a clock, everywhere it
     opens: the strip's History ▾, Full screen's rail, the phone's rail, the band's own button -- never ☰, which is
     the menu. The Coach is a speech bubble with the wand in it (Part 4's recommendation, decision 21), not the ✦
     that read as another product's. */
  const CLOCK = `<svg class="cm-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.6V8l2.4 1.6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  /* A drawer's open/shut and the way back are a thin chevron, not a filled ▾ in a button (Rob, 2026-10-25: "Look for
     proper iconography and sizing for moderately minimalistic arrows"). Down is open; shut turns it to point right. */
  const CHEV_PATH = (d) => `<svg class="cm-icon cm-chev" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const CHEV_DOWN = CHEV_PATH("M4 6l4 4 4-4"), CHEV_LEFT = CHEV_PATH("M10 4L6 8l4 4");
  /* Two arrows passing: one thing for another (Replace, on a mana source). */
  const SWAP_ICON = `<svg class="cm-icon cm-swap-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M2.5 5.5h10M10 3l2.5 2.5L10 8M13.5 10.5h-10M6 8l-2.5 2.5L6 13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const chevToggle = (shut, action, label) => ib(CHEV_DOWN, action, label, {}, {cls: `compact cm-chev-toggle${shut ? " is-shut" : ""}`, pressed: !shut});
  const COACH = `<svg class="cm-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M3 2.25h10A1.75 1.75 0 0 1 14.75 4v5.75A1.75 1.75 0 0 1 13 11.5H7.25L4 14.25V11.5H3A1.75 1.75 0 0 1 1.25 9.75V4A1.75 1.75 0 0 1 3 2.25z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path d="M4.3 9.9l4.9-3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M10.5 3l.56 1.43 1.53.09-1.19.97.39 1.49-1.29-.83-1.29.83.39-1.49-1.19-.97 1.53-.09z" fill="currentColor"/></svg>`;

  /* The step ribbon: the handoff's seven, each the engine's phases it covers. */
  const STEPS = [["Untap", ["UNTAP"]], ["Upkeep", ["UPKEEP"]], ["Draw", ["DRAW"]], ["Main 1", ["MAIN1"]],
    ["Combat", ["COMBAT_BEGIN", "COMBAT_DECLARE_ATTACKERS", "COMBAT_DECLARE_BLOCKERS", "COMBAT_FIRST_STRIKE_DAMAGE", "COMBAT_DAMAGE", "COMBAT_END"]],
    ["Main 2", ["MAIN2"]], ["End", ["END_OF_TURN", "CLEANUP"]]];
  /* A step as the strip says it on another player's turn (item 12): "Maya's combat · you may respond". */
  const THEIR_STEP = {Untap: "untap step", Upkeep: "upkeep", Draw: "draw step", "Main 1": "first main phase", Combat: "combat", "Main 2": "second main phase", End: "end step"};
  const COMBAT_STEP = {COMBAT_BEGIN: "beginning of combat", COMBAT_DECLARE_ATTACKERS: "declare attackers", COMBAT_DECLARE_BLOCKERS: "declare blockers",
    COMBAT_FIRST_STRIKE_DAMAGE: "first-strike damage", COMBAT_DAMAGE: "combat damage", COMBAT_END: "end of combat"};
  const stepAt = (phase) => STEPS.findIndex(([, phases]) => phases.includes(phase));
  /* A seat's color is its commander's first color (the handoff's TINTS); a seat with none takes a status color. */
  const WUBRG = ["W", "U", "B", "R", "G"];
  const SEAT_COLORS = ["var(--st-reserved)", "var(--st-buy)", "var(--st-pull)", "var(--st-standin)"];
  const LOGO = "assets/crankmagic/crankmagic-logo-wand-v3-256.webp";
  const RETRY_MAX = 10000;
  /* The two views, and the one this person last chose, remembered on this device. THE TABLE VIEW IS GONE (ROB-673; Rob, 2026-12-21: "First, let's get rid of the
     table view"). REALM IS THE DEFAULT (ROB-725; Rob, 2026-12-27: "we want to default to the 3D view now", and "Both assumptions are
     right"): once per browser, a kept view that is not 3D goes to 3D, the old table view with it; after that a person's own choice is
     kept. A phone draws its own layout whichever is kept. The mark is a record, not a setting: Restore Play defaults leaves it. */
  const VIEWS = [["full", "⛶", W.realm], ["focus", "◧", W.playmat]];
  const VIEW_KEY = "cm-board-view", VIEW_SWITCHED_KEY = "cm-board-view-switched";
  let mode = (() => {try {
    const v = localStorage.getItem(VIEW_KEY), known = VIEWS.some(([k]) => k === v);
    if (!localStorage.getItem(VIEW_SWITCHED_KEY)) {
      if (v !== null && v !== "full") localStorage.setItem(VIEW_KEY, "full");
      localStorage.setItem(VIEW_SWITCHED_KEY, "1");
      return "full";
    }
    return known ? v : "full";
  } catch {return "full";}})();
  let inspection = null, inspectionFrom = null, actionsShut = false;
  let lifeShut = false;
  try {lifeShut = localStorage.getItem("cm-board-life-shut") === "1";} catch {/* the list stays open for this page only */}
  let actionCard = null, draftRevision = null;
  let choiceFlow = null, flowPaused = false, popupDrawers = null, flowFrom = null;
  /* "All remaining" picked on a trigger's target row (ROB-702): which answer, for which question and revision, and whether Confirm
     has opened its are-you-sure (allAsk). Any other pick, a new question or Cancel forgets it. */
  let allAt = null, allAsk = false;
  const allChosen = (d, step) => allAt && d && allAt.choice === d.id && allAt.revision === view.revision && step?.status === 'confirm' && step.index === allAt.index
    ? {label: allAt.label, direct: allAt.direct === true} : null;
  /* ONE RECIPIENT FOR ALL, OR EACH ITS OWN (ROB-711; Rob, 2026-12-27: "I want the option up front to first select which path I want
     to take. Select individual recipients or send all triggers to one recipient"). Copies of one trigger still to aim (the room's
     `remaining`, ROB-702) first ask which way: `trigPath` is that answer, "all" or "each", for this match and this trigger's
     question, kept while its copies are asked and forgotten when the game asks anything else. `trigShut` is the players whose
     recipients are folded away in that list ("I just click the player name row, and that collapses all of its valid targets"). */
  let trigPath = null, trigShut = null;
  const trigKey = d => view && d && /^trigger-targets:/.test(String(d.id)) ? `${view.matchId}|${d.title}` : null;
  /* A question that offers the choice: two or more copies still unaimed, and a recipient every one of them could take. */
  const trigBatch = d => !!trigKey(d) && d.remaining > 1 && d.options.some(o => o.allRemaining === true);
  const trigWay = d => trigPath && trigPath.key === trigKey(d) ? trigPath.path : null;
  /* ONE ACTION, SEVERAL RECIPIENTS (ROB-712; Rob, 2026-12-27: "This approach would apply for each action in a stack where there is
     more than one recipient and where the recipient can be the same. In instances where you must choose different recipients,
     then we would skip that initial question and go directly into individual selection"). A spell, ability or trigger that names
     two or more targets of its own ("target creature gets +1/+1" three times, Seeds of Strength) asks the two ways first when one
     recipient may take them all -- an offer the engine makes with the same target in every slot -- and goes straight to choosing
     each where the rules want them different ("another target"). The way chosen rides on the flow itself (`choiceFlow.way`), so
     it ends with that cast. Recipients are grouped by player either way, and the players folded away are `trigShut`, keyed by
     `groupKey`: the trigger's question, or this question and the card being cast. */
  const groupKey = d => trigKey(d) ?? (view && d ? `${view.matchId}|${d.id}|${d.kind === 'priority' ? actionCard ?? '' : ''}` : null);
  const isShut = (d, id) => !!(trigShut && trigShut.key === groupKey(d) && trigShut.ids.has(String(id)));
  const groupHead = (id, n, shut) => `<button type="button" class="cm-flow-group-head" data-action="board-flow-group" data-owner="${e(String(id))}" aria-expanded="${!shut}" aria-label="${e(`${controllerName(id)}: ${n} ${n === 1 ? 'recipient' : 'recipients'}; ${shut ? 'show' : 'hide'} them`)}"><span class="cm-flow-caret" aria-hidden="true">${shut ? '▸' : '▾'}</span><span class="cm-flow-group-name">${e(controllerName(id))}</span><b class="cm-flow-group-n">${n}</b></button>`;
  const slotKey = n => /^target:\d+:\d+$/.test(String(n?.key));
  const sameValue = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  /* The flow's step, when it asks one of an action's two or more target slots: how many slots, which one this is, whether it is
     the first, and the recipients one offer puts in every slot (`same`, as JSON). Null for anything else. */
  function multiSlots(step) {
    if (!choiceFlow || step.status !== 'choose' || !step.choices.length || !step.choices.every(c => c.kind === 'target' && slotKey(c))) return null;
    const live = new Set(step.choices.flatMap(c => c.indices)), rows = choiceFlow.rows.filter(r => live.has(r.index));
    const slots = new Set(rows.flatMap(r => r.path.filter(slotKey).map(n => n.key)));
    if (slots.size < 2) return null;
    const same = new Set();
    for (const r of rows) {const t = r.path.filter(slotKey); if (t.length === slots.size && t.every(n => sameValue(n.value, t[0].value))) same.add(JSON.stringify(t[0].value));}
    const done = step.trail.filter(slotKey).length;
    return {count: slots.size, at: done + 1, first: done === 0, same};
  }
  /* REPLACING ONE SOURCE'S MANA (Rob, 2026-12-21: "I want to be able to click that swamp in the confirm screen, press replace.
     Then on my battlefield, tap the basic mana, then tap the signet"). `lastFlow` is the last cast or activation this board sent
     from priority, and its picks (modes, targets), so a payment question the room asks after it can be backed out of and taken
     again. `manaSwap`, while the player taps the mana they want instead, is what to take again on Cast: {cardId, act, selections,
     match, name, source, mana}. */
  let lastFlow=null, manaSwap=null;
  /* The payment on screen (payNow): {key, way, open} -- the question, the option shown, the row whose Replace is open. `keepPay`,
     the sources left alone when one was replaced by hand; `flowReturn`, the picks Back goes back to; `replaying` holds askPayment
     off while a cast's picks are made again. */
  let pay=null, keepPay=null, flowReturn=null, replaying=false;
  /* A swap ends (cast, canceled, another card begun): the Actions drawer Replace tucked away comes back. */
  const endSwap = () => {if(manaSwap?.railWas)stageRail=true;manaSwap=null;};
  const flowContext = () => ({match:view.matchId,revision:view.revision,seat:view.seat,choice:view.decision.id});
  const decisionPopup = () => !!view?.decision && view.status!=="finished" && !view.spectator && (choiceFlow !== null || actionCard !== null || !['priority','draw'].includes(view.decision.kind));
  const pathOptions = options => options.map(o => {
    if(o.decisionPath)return {index:o.index,label:o.detail || o.label,path:o.decisionPath};
    // Older room snapshots already carry typed target facts. Keep their targets separate too.
    const path=[],source=view.decision.sourceId ?? (o.act?o.cardId:null);
    if(source!=null)path.push({key:'source',value:source,label:findCard(source)?.name || o.label,kind:'source'});
    if(o.act)path.push({key:'action',value:o.act,label:({cast:'Cast',activate:'Activate','activate-mana':'Tap for mana','play-land':'Play'})[o.act] || o.label,kind:'action'});
    if(o.detail)path.push({key:'detail',value:o.detail,label:o.detail,kind:'option'});
    const groups=o.targetGroups || (o.target?[{targets:[o.target]}]:[]);
    if(!groups.length && !o.act && o.cardId!==undefined)path.push({key:'card',value:o.cardId,label:o.label,kind:'card'});
    groups.forEach((g,i)=>g.targets.forEach((t,j)=>path.push({key:`target:${i}:${j}`,value:[t.kind,t.id],label:t.kind==='player'?nameOf(t.id):`${findCard(t.id)?.name || o.label} · ${controllerName(t.controllerId ?? findCard(t.id)?.controller)}`,kind:'target'})));
    if(!groups.length && !o.act && o.cardId===undefined)path.push({key:'option',value:o.index,label:o.label,kind:'option'});
    return {index:o.index,label:o.detail || o.label,path};
  });
  /* A CARD DROPPED ON WHAT IT CAN TARGET (ROB-689): the pop-up opens with that target already picked. `flowAim` is the target
     ([kind, id]) and the offers that name it; aimFlow makes the picks that lead only there, stops where the player has more than
     one way to it (which ability, which mode), and goes on after they pick. They are ordinary picks: Back undoes them, and
     nothing is sent until Confirm. */
  let flowAim=null;
  const sameTarget=(value,to)=>Array.isArray(value) && value[0]===to[0] && String(value[1])===String(to[1]);
  function aimFlow() {
    while(flowAim && choiceFlow){
      const step=CrankChoiceFlow.step(choiceFlow);if(step.status!=='choose')return;
      const ways=step.choices.filter(c=>c.indices.some(i=>flowAim.indices.has(i)));
      const at=ways.find(c=>c.kind==='target' && sameTarget(c.value,flowAim.to)),pick=at || (ways.length===1 && step.choices.length>1 ? ways[0] : null);
      if(!pick)return;
      choiceFlow=CrankChoiceFlow.select(choiceFlow,pick.id);
      if(at)flowAim=null;
    }
  }
  function beginChoice(cardId, act = null, group = null, from = null, aim = null, only = null) {
    const d=view?.decision;
    if(!d || sending || d.kind!=='priority')return;
    let options=d.options.filter(o=>(group!==null ? o.label===group : o.cardId===cardId || o.preparedFrom===cardId) && (!act || o.act===act) && (!only || only.has(o.index)) && !['pass','resolve-all','undo-land','undo-mana','undo-play'].includes(o.act));
    if(!options.length)return;
    /* WHICH OF TWO IDENTICAL CARDS IN YOUR HAND IS NO CHOICE (ROB-734: "Plains 1 / Plains 2" on every land drop): begun from the
       card's name rather than from one card of it, the first of those alike in everything the room says of them stands for the
       rest. A card pressed itself is always that very card. */
    if(group!==null){const firsts=new Map();for(const o of options){const c=handCard(o.cardId),k=c?.name?stateKey(c):`${o.cardId}`;if(!firsts.has(k))firsts.set(k,o.cardId);}
      const keep=new Set(firsts.values());options=options.filter(o=>keep.has(o.cardId));}
    /* Another card begun ends a swap, but tapping one for mana is what the swap is waiting for: from the Actions drawer too, the
       only list of lands a phone may show (board-flow-confirm ends it if what is confirmed was no mana after all). */
    if(manaSwap && cardId!==manaSwap.cardId && !options.some(o=>o.act==='activate-mana'))endSwap();
    flowFrom=C.focusKey(from || document.activeElement);actionCard=cardId;draftRevision=view.revision;picked=[];flowPaused=false;alsoOpen=false;
    choiceFlow=CrankChoiceFlow.create(pathOptions(options),flowContext());
    flowAim=aim;aimFlow();
    showing=null;held=null;peek(null);draw();askPayment();
  }
  /* Asked in a run you chose Resolve all for: this answer goes for the same question each time the run asks it (Rob, 2026-10-09:
     "Yes to all"; game/room/room.mjs). Said by the pane and the pop-up alike. */
  const forRunNote = d => d.forRun ? `<p class="cm-muted cm-board-for-run">Resolve all: your answer goes for this same question each time the run asks it.</p>` : "";
  /* The legend rule, gone back from (Rob, 2026-12-17; game/room/answer-back.mjs): the room says Cancel goes back to the choice in
     your own spell or ability that led to it (`cancel.way` "rewind", `cancel.to` the question in its words). Said above the
     choices, so Cancel is not read as keeping neither legend. */
  const rewindNote = d => d.cancel?.way==='rewind' ? `<p class="cm-muted cm-board-rewind">Cancel goes back to “${e(d.cancel.to || 'your choice')}”, so you can choose again.</p>` : "";
  /* WHAT IS ASKED, IN THE CARD'S WORDS (ROB-734): the room's `ask`, the resolving card's own clause, where it has one; else the
     question's title. A symbol is drawn, and said in words. */
  const askOf = d => String(d.ask || d.title || "");
  const askHtml = text => e(text).replace(/\{[^}]+\}/g, symbolHtml);
  const symbolHtml = symbol => C.mana(symbol).replace(/aria-label="[^"]*"/, `role="img" aria-label="${e(symbolWords(symbol))}"`);
  /* MANA, SAID (ROB-734: "Mana choice buttons show only a symbol"): the symbols stay what is seen; "Black mana", "2 green mana"
     and "White and blue mana" are what is heard. */
  const symbolWords = symbol => {const k=symbol.slice(1,-1);return k==='T' ? "tap" : k==='Q' ? "untap" : /^\d+$/.test(k) ? `${k} mana` : k==='X' ? "X mana"
    : `${k.split('/').map(x=>x==='P' ? "2 life" : MANA_WORD[x]?.toLowerCase() || x).join(" or ")}${k.endsWith('/P') ? "" : " mana"}`;};
  const onlySymbols = text => /^(\{[^}]+\}\s*)+$/.test(String(text || "").trim());
  function manaWords(text) {
    const n=new Map();for(const symbol of String(text).match(/\{[^}]+\}/g) || []){const k=symbol.slice(1,-1);n.set(k,(n.get(k) || 0)+1);}
    const said=[...n].map(([k,count])=>MANA_WORD[k] ? `${count>1?`${count} `:''}${MANA_WORD[k].toLowerCase()}` : symbolWords(`{${k}}`).replace(/ mana$/,''));
    const all=`${said.join(" and ")} mana`;return all[0].toUpperCase()+all.slice(1);
  }
  /* LIKELY COLORS FIRST (ROB-734: {G}{G} last of Selvala's fifteen pairs in a mono-green deck): mana all in your commander's colors,
     then colorless, then the rest. Every color the rules allow stays on offer, in the order the room gave it within each. */
  const manaRank = text => {const own=identityOf(players().find(p=>isYou(p.playerId)) || {}),made=String(text || "").match(/\{[^}]+\}/g) || [];
    return !own.length ? 0 : Math.max(0,...made.map(x=>x.slice(1,-1)).map(k=>own.includes(k) ? 0 : WUBRG.includes(k) ? 2 : k==='C' ? 1 : 0));};
  const likelyFirst = (list, words) => list.map((x,i)=>({x,i,rank:onlySymbols(words(x)) ? manaRank(words(x)) : 0})).sort((a,b)=>a.rank-b.rank || a.i-b.i).map(o=>o.x);
  /* TWO OF ONE NAME, TOLD APART BY WHAT THEY ARE DOING (ROB-734: "Goblin a" to "Goblin g"): tapped, attacking, blocking, damage,
     counters, what is attached, what already aims at it -- the public state a player would look at the table for. */
  const aimedAt = id => (view.state.stack || []).filter(s=>(s.targets || []).flat().some(t=>t?.kind==="object" && t.id===id)).map(s=>s.faceDown || !s.name ? "a face-down spell" : s.name);
  const stateMarks = c => [c.tapped ? "tapped" : "", ...combatOf(c).map(f=>f.said), c.damage ? `${c.damage} damage` : "", ...Object.entries(c.counters || {}).map(([k,n])=>`${n} ${k} counter${n===1?'':'s'}`),
    /(^|,)new$/.test(view.decision?.apart?.[c.cardId] || "") && c.types?.includes("Creature") ? "new this turn" : "", ...riders(c).map(controlName), ...aimedAt(c.cardId).map(name=>`targeted by ${name}`)].filter(Boolean);
  /* Everything the room says of a card but which one it is; two with one key are the same card to a player. */
  const stateKey = c => JSON.stringify([Object.fromEntries(Object.entries(c).filter(([k])=>k!=="cardId")),combatOf(c).map(f=>f.said),aimedAt(c.cardId),view.decision?.apart?.[c.cardId] ?? null]);
  const handCard = id => players().find(p=>isYou(p.playerId))?.zones.Hand.cards.find(c=>c.cardId===id);
  /* The words beside each of several cards of one name, by card: their state, and where one is tapped, "untapped" for those that are
     not. Cards still alike in it keep none of their own. */
  function twinWords(ids) {
    const cards=ids.map(id=>findCard(id)).filter(Boolean),tapped=cards.some(c=>c.tapped);
    const sizes=new Set(cards.map(c=>`${c.power}/${c.toughness}`)).size>1;
    return new Map(cards.map(c=>[c.cardId,[sizes && c.power!=null ? `${c.power}/${c.toughness}` : "",...stateMarks(c),tapped && !c.tapped ? "untapped" : ""].filter(Boolean).join(", ")]));
  }
  /* The pop-up's card is its name (Rob, 2026-12-23: "Show the picture of the card as a pop-up when I hover on the card's name in
     that window. Remove that space"): a hover shows the picture large (peek), a press opens the card; no picture slot between the
     name and the choices, so the gap above them is the gap below. */
  /* An action of yours begun from priority is named by itself ("Play Plains", "Cast Stroke of Midnight"), never "Your priority". */
  const flowName = d => {if(d.kind!=='priority' || !choiceFlow)return "";const o=d.options.find(x=>x.index===choiceFlow.rows[0]?.index);return o ? `${({"play-land":"Play",cast:"Cast",activate:"Use","activate-mana":"Tap"})[o.act] || ""} ${o.label}`.trim() : "";};
  function flowDecision(d) {
    /* CANCELED, AND WAITING ON THE PLAYER'S WORD (ROB-205; Rob, 2026-11-19: "The Resume pop-up would be ok if it included 'Confirm
       Cancel' button that canceled out of that loop entirely"). The room says how this question may be canceled (game/room/room.mjs,
       `decision.cancel`): an answer the game owes gets Resume and Confirm cancel; one the rules need answered gets Resume and why,
       in the room's words. A board on an older room (no `cancel`) keeps Resume alone. */
    if(flowPaused){
      const c=d.cancel,why=c&&c.way===null&&c.why?`<p class="cm-muted cm-board-cancel-why">${e(c.why)}</p>`:'';
      const confirm=c&&c.way==='confirm'?b('Confirm cancel','board-cancel-confirm',{choice:d.id},false,{disabled:sending}):'';
      return `<section class="cm-board-decision cm-choice-flow is-paused" id="cm-board-decision" aria-label="${e(d.title)}"><h2>${e(d.kind==='priority' ? findCard(actionCard)?.name || d.title : d.title)}</h2>${why}<div class="cm-decide-actions">${b('Resume','board-flow-resume',{},true,{disabled:sending})}${confirm}</div></section>`;
    }
    if(!choiceFlow)choiceFlow=CrankChoiceFlow.create(pathOptions(d.options),flowContext());
    const step=CrankChoiceFlow.step(choiceFlow),source=findCard(step.trail.find(n=>n.kind==='source')?.value ?? actionCard ?? d.sourceId),ready=step.status==='confirm';
    const label=node=>askHtml(node.label);
    const visual=node=>{const id=['mana-source','source','card'].includes(node.kind) ? node.value : node.kind==='target' && node.value?.[0]==='object' ? node.value[1] : null;const c=findCard(id);return c?.name?`<img class="cm-flow-thumb" src="${e(pictureOf(c.name,c))}" alt="" data-fallback-name="${e(c.name)}">`:'';};
    /* TWO OF ONE NAME (ROB-734). Those the same in every way a player can see are one row, ×N, as a stack is in every other question
       (Rob, 2026-10-25: "stack cards that are identical and have an x# on them ... I can then click that stack to select one"): the
       first of them is picked. The rest say what sets them apart; only what no words can still tell apart keeps its mark. */
    const cardOf=c=>c.kind==='target' ? (c.value?.[0]==='object' ? findCard(c.value[1]) : null) : Number.isInteger(c.value) && !['cost','amount','count','mode','mana','player'].includes(c.kind) && findCard(c.value)?.name===c.label ? findCard(c.value) : null;
    const alike=new Map();for(const c of step.choices){const seen=cardOf(c),k=seen?.name && !seen.faceDown ? `${c.kind}|${c.label}|${stateKey(seen)}` : `only|${c.id}`;if(alike.has(k))alike.get(k).push(c);else alike.set(k,[c]);}
    const firstOf=new Map([...alike.values()].map(list=>[list[0],list.length]));
    const duplicates=new Set([...firstOf.keys()].filter((c,i,all)=>all.some((x,j)=>j!==i && x.label===c.label)).map(c=>c.label));
    const beside=new Map();for(const name of duplicates){const twins=[...firstOf.keys()].filter(c=>c.label===name && cardOf(c)),words=twinWords(twins.map(c=>cardOf(c).cardId)),all=[...words.values()];
      for(const c of twins){const w=words.get(cardOf(c).cardId) || "";beside.set(c,w && all.filter(x=>x===w).length===1 ? w : `${w ? `${w} · ` : ""}${twinMark(cardOf(c).cardId) || twins.indexOf(c)+1}`);}}
    const besideHtml=c=>firstOf.get(c)>1 ? ` <small class="cm-flow-same">×${firstOf.get(c)}${beside.has(c) && !/^\d+$|^[a-z]$/.test(beside.get(c)) ? ` · ${e(beside.get(c))}` : ""}</small>`
      : duplicates.has(c.label) ? ` <small>${e(beside.get(c) ?? [...firstOf.keys()].filter(n=>n.label===c.label).indexOf(c)+1)}</small>` : '';
    /* Under a player's name (grouped, below) a card's row is its name alone: whose it is, the heading says. */
    const shortLabel=c=>c.kind==='target' && c.value?.[0]==='object' ? {...c,label:String(c.label).replace(/ · [^·]+$/,'')} : c;
    const choiceButton=(c,i,{grouped=false,action='board-flow-choice'}={})=>`<button type="button" class="v-button cm-flow-option" data-action="${action}" data-flow-choice="${i}" data-indices="${c.indices.join(" ")}" data-kind="${e(c.kind)}"${['target','card','mana-source'].includes(c.kind)?` data-peek-card="${e(c.kind==='target'?c.value?.[1]:c.value)}"`:""} data-revision="${view.revision}" data-choice="${e(d.id)}" data-match="${e(view.matchId)}"${onlySymbols(c.label)?` aria-label="${e(manaWords(c.label))}"`:''}${sending?' disabled':''}>${visual(c)}<span>${label(grouped?shortLabel(c):c)}</span>${besideHtml(c)}</button>`;
    const landChoice=c=>c.kind==='target' && c.value?.[0]==='object' && findCard(c.value[1])?.types?.includes('Land');
    const rest=step.choices.filter(c=>!landChoice(c)),lands=step.choices.filter(landChoice);
    /* ALL REMAINING (ROB-702; Rob, 2026-12-26: "to the right of the target name, justified to the right of the row box, is a all
       triggers or other wording"): a target every trigger still unaimed could take carries, at the right end of its row, the one
       press that sends them all there -- "All remaining", Rob's own words for it, with how many it sends. Confirm then asks once
       more (allAsk). Only where the room marks it (`allRemaining`, game/engine/rules/trigger.mjs); never on a row that stands
       for more than one answer. */
    const allFor=c=>d.remaining>1 && c.indices.length===1 && d.options.find(o=>o.index===c.indices[0])?.allRemaining===true;
    const allButton=(c,i)=>`<button type="button" class="v-button compact cm-flow-all" data-action="board-flow-all" data-flow-choice="${i}" data-revision="${view.revision}" data-choice="${e(d.id)}" data-match="${e(view.matchId)}" aria-label="${e(`All remaining: send all ${d.remaining} remaining triggers at ${c.label}`)}"${sending?' disabled':''}>All remaining <b>×${d.remaining}</b></button>`;
    /* ROB-711: the way chosen for a trigger's copies (trigPath), and whether its recipients are drawn under each player's name. */
    const batch=trigBatch(d),way=trigWay(d),oneWay=batch && way==='all';
    /* ROB-712: an action's own target slots (multiSlots); the two ways only where one recipient may take every slot. */
    const multi=batch?null:multiSlots(step),mway=multi?choiceFlow.way ?? null:null,asksWays=!!multi && multi.first && multi.same.size>0;
    const oneSlot=asksWays && mway==='all';
    const grouping=(!!multi || (!!trigKey(d) && (batch || !!way))) && step.status==='choose' && step.choices.length>0 && step.choices.every(c=>c.kind==='target');
    const renderChoices=(nodes,grouped=false)=>likelyFirst(nodes.filter(c=>firstOf.has(c)),c=>c.label).map(c=>{const i=step.choices.indexOf(c);
      /* Send all to one: a recipient row picks that recipient for every copy (board-flow-one); it needs no All remaining of its own. */
      if(oneWay || oneSlot)return choiceButton(c,i,{grouped,action:'board-flow-one'});
      return allFor(c)?`<div class="cm-flow-row">${choiceButton(c,i,{grouped})}${allButton(c,i)}</div>`:choiceButton(c,i,{grouped});}).join('');
    const withLands=(nodes,grouped=false)=>{const r=nodes.filter(c=>!landChoice(c)),l=nodes.filter(landChoice);
      return r.length && l.length ? `${renderChoices(r,grouped)}<details class="cm-flow-lands cm-board-lands-group" data-lands-for="${e(d.id)}"${landsOpen===view.decision.id?' open':''}><summary>Lands ${l.length}</summary>${renderChoices(l,grouped)}</details>` : renderChoices(nodes,grouped);};
    /* BY PLAYER, WITH A CARET (ROB-711; Rob: "I want the recipients grouped underneath the player name ... next to each player name,
       there would be a caret to collapse that section, or ... I just click the player name row"). A player's own row and what they
       control sit under their name, yours first; the name's row is one button, caret and all, folding that player's recipients away
       and back, for every copy of this trigger (trigShut). */
    /* A cast's option names the card being cast, not its target: there, whose a recipient is comes from the card itself. */
    const ownerOfChoice=c=>{const o=d.options.find(x=>x.index===c.indices[0]);return c.value?.[0]==='player' ? c.value[1] : multi ? (findCard(c.value?.[1])?.controller ?? o?.controllerId) : (o?.controllerId ?? findCard(c.value?.[1])?.controller);};
    const groupedChoices=nodes=>{
      /* The player first in their own section, then what they control. */
      const by=new Map();for(const c of [...nodes.filter(c=>c.value?.[0]==='player'),...nodes.filter(c=>c.value?.[0]!=='player')]){const id=ownerOfChoice(c);if(!by.has(id))by.set(id,[]);by.get(id).push(c);}
      const order=[...by.keys()].sort((a,b)=>(isYou(b)-isYou(a)) || (a??99)-(b??99));
      return `<div class="cm-flow-groups">${order.map(id=>{const list=by.get(id),shut=isShut(d,id);
        return `<section class="cm-flow-group${isYou(id)?' is-mine':''}${shut?' is-shut':''}" data-owner="${e(String(id))}">${groupHead(id,list.length,shut)}${shut?'':`<div class="cm-flow-group-body">${withLands(list,true)}</div>`}</section>`;}).join('')}</div>`;};
    /* Send all to one: only the recipients every copy still unaimed could take -- or, for one action's slots, every slot. */
    const shown=oneWay ? step.choices.filter(allFor) : oneSlot ? step.choices.filter(c=>multi.same.has(JSON.stringify(c.value))) : step.choices;
    const choices=grouping ? groupedChoices(shown) : withLands(shown);
    /* The two ways, asked first (Rob: "If I select send all triggers to one recipient, then I'm given the list of valid recipients. If
       I choose individual recipients, then it uses the same approach it currently does"). Symbols first; the names say it whole. */
    if(batch && !way && step.status==='choose' && !choiceFlow.selections.length){
      const heading=source?.name?`<button class="cm-flow-inspect cm-flow-name" type="button" data-action="board-combat-inspect" data-card="${source.cardId}" data-peek-card="${source.cardId}" aria-label="Inspect ${e(source.name)}">${e(source.name)}</button>`:e(d.title);
      return `<section class="cm-board-decision cm-choice-flow cm-flow-paths" id="cm-board-decision" data-choice-id="${e(d.id)}" data-match-id="${e(view.matchId)}" data-flow-status="paths" aria-label="${e(d.title)}"><h2>${heading}</h2>${forRunNote(d)+rewindNote(d)}
      <div class="cm-board-options cm-flow-path-options" role="group" aria-label="${e(`${d.remaining} triggers to aim`)}">
        <button type="button" class="v-button cm-flow-path" data-action="board-flow-path" data-path="all" data-choice="${e(d.id)}" aria-label="${e(`Send all ${d.remaining} triggers to one recipient`)}"${sending?' disabled':''}><span class="cm-flow-path-glyph" aria-hidden="true">⇉</span><span>Send all to one</span><b>×${d.remaining}</b></button>
        <button type="button" class="v-button cm-flow-path" data-action="board-flow-path" data-path="each" data-choice="${e(d.id)}" aria-label="${e(`Choose a recipient for each of the ${d.remaining} triggers`)}"${sending?' disabled':''}><span class="cm-flow-path-glyph" aria-hidden="true">☰</span><span>Choose each</span></button>
      </div>
      <div class="cm-decide-actions">${d.kind!=='priority'?stepBackButton():''}${b('Cancel','board-flow-cancel',{},false,{disabled:sending})}</div></section>`;
    }
    /* ROB-712: the same two ways for one action's own target slots, where one recipient may take them all. */
    if(asksWays && !mway){
      const heading=source?.name?`<button class="cm-flow-inspect cm-flow-name" type="button" data-action="board-combat-inspect" data-card="${source.cardId}" data-peek-card="${source.cardId}" aria-label="Inspect ${e(source.name)}">${e(source.name)}</button>`:e(d.title);
      const back=choiceFlow.selections.length?b('Back','board-flow-back',{},false,{disabled:sending}).replace('>Back</button>',`>${CHEV_LEFT}<span>Back</span></button>`):'';
      return `<section class="cm-board-decision cm-choice-flow cm-flow-paths" id="cm-board-decision" data-choice-id="${e(d.id)}" data-match-id="${e(view.matchId)}" data-flow-status="paths" data-slots="${multi.count}" aria-label="${e(d.title)}"><h2>${heading}</h2>${forRunNote(d)+rewindNote(d)}
      <div class="cm-board-options cm-flow-path-options" role="group" aria-label="${e(`${multi.count} targets to choose`)}">
        <button type="button" class="v-button cm-flow-path" data-action="board-flow-path" data-path="all" data-choice="${e(d.id)}" aria-label="${e(`Send all ${multi.count} targets to one recipient`)}"${sending?' disabled':''}><span class="cm-flow-path-glyph" aria-hidden="true">⇉</span><span>Send all to one</span><b>×${multi.count}</b></button>
        <button type="button" class="v-button cm-flow-path" data-action="board-flow-path" data-path="each" data-choice="${e(d.id)}" aria-label="${e(`Choose a recipient for each of the ${multi.count} targets`)}"${sending?' disabled':''}><span class="cm-flow-path-glyph" aria-hidden="true">☰</span><span>Choose each</span></button>
      </div>
      <div class="cm-decide-actions">${back}${d.kind!=='priority'?stepBackButton():''}${b('Cancel','board-flow-cancel',{},false,{disabled:sending})}</div></section>`;
    }
    const review=step.trail.filter(n=>!['source','action','count'].includes(n.kind) && !(n.key==='payment-method' && !n.value.length));
    const reviewRows=[];
    /* A source's row on the confirm screen ends in Replace (swapSpell): that mana is not spent, and the player taps what they
       want instead (manaSwap). Only where the cast can be taken again: not yet sent, or the room's own payment question for it. */
    const swapKey=`${d.id}:${view.revision}`,swappable=ready && !!swapSpell(d,step);
    /* Your own cast or activation, not yet sent: its cost, and its sources as the payment's rows (offerPay). */
    const offered=ready && d.kind==='priority' ? offerPay(d,step) : null;
    for(let i=0;i<review.length;i++){
      const n=review[i];if(n.key==='mana-payment' && n.reviewLabel==='')continue;
      if(offered && /^mana-(source|color):/.test(n.key))continue;
      const output=n.kind==='mana-source' && review[i+1]?.key.startsWith('mana-color:') ? review[++i] : null;
      const inner=`${visual(n)}<span>${n.key==='mana-payment'?'Pay':label(n)}</span>${output?label(output):n.key==='mana-payment'?label({...n,label:n.reviewLabel ?? n.label}):''}`;
      if(swappable && n.kind==='mana-source'){
        const what=`${n.label}${output?` ${output.label}`:''}`;
        reviewRows.push(`<li data-kind="mana-source" class="cm-flow-swappable"${n.automatic?' data-automatic="true"':''}>${inner}<button type="button" class="cm-flow-swap" data-action="board-flow-swap" data-swap-key="${e(swapKey)}" data-source="${e(String(n.value))}" data-mana="${e(output?.label ?? '')}" aria-label="${e(`Replace ${what}: tap other mana instead`)}" title="Tap other mana instead"${sending?' disabled':''}>${SWAP_ICON}<span>Replace</span></button></li>`);
      }
      else reviewRows.push(`<li data-kind="${e(n.kind)}"${n.automatic?' data-automatic="true"':''}>${inner}</li>`);
    }
    if(offered)reviewRows.push(payRows(d,offered.items));
    /* Under the card's name, what it asks of you, in its words (ROB-734): the resolving card's clause, a "may"'s whole sentence, or,
       choosing how to use an ability, the ability. A question of targets is said by its own list and notes. */
    const using=d.kind==='priority' ? step.trail.find(n=>n.kind==='ability')?.label || '' : targetChoice(d) || !source?.name ? '' : askOf(d).replace(`${source.name}: `,'');
    const askLine=ready && d.kind==='priority' || !using || using===source?.name ? '' : `<p class="cm-flow-ask">${askHtml(using)}</p>`;
    const forRun = askLine + forRunNote(d) + rewindNote(d);
    /* "All remaining" chosen (allAt): the review says so, and Confirm asks once more before anything is sent (Rob: "I get a pop-up
       saying, are you sure you want to send all triggers at, and then the card's name ... confirm or cancel"). Cancel goes back to
       the list with nothing assigned. */
    const all=allChosen(d,step);
    if(all && allAsk)return `<section class="cm-board-decision cm-choice-flow cm-flow-all-ask" id="cm-board-decision" data-choice-id="${e(d.id)}" data-match-id="${e(view.matchId)}" role="alertdialog" aria-labelledby="cm-flow-all-q"><h2 id="cm-flow-all-q">Are you sure you want to send all ${d.remaining} remaining triggers at ${e(all.label)}?</h2>
      <div class="cm-decide-actions">${b('Confirm','board-flow-all-confirm',{revision:String(view.revision),choice:d.id,match:view.matchId},true,{disabled:sending})}${b('Cancel','board-flow-all-cancel',{},false,{disabled:sending})}</div></section>`;
    if(all)reviewRows.push(`<li data-kind="all-remaining" class="cm-flow-all-note"><span>All remaining</span><b>×${d.remaining}</b></li>`);
    /* Send all to one, said above its recipients: how many go to the one picked. */
    const oneNote=oneWay && !ready ? `<p class="cm-flow-path-note" aria-label="${e(`Send all ${d.remaining} triggers to one recipient`)}"><span aria-hidden="true">⇉</span> All to one <b>×${d.remaining}</b></p>` : '';
    /* Back on the list of a way chosen (nothing picked yet) goes back to the two ways. */
    /* ROB-712: one action's slots. Send all to one says how many slots the one pick fills; Choose each, which slot this is. */
    const slotNote=oneSlot ? `<p class="cm-flow-path-note cm-flow-slot-note" aria-label="${e(`Send all ${multi.count} targets to one recipient`)}"><span aria-hidden="true">⇉</span> All to one <b>×${multi.count}</b></p>`
      : multi ? `<p class="cm-flow-path-note cm-flow-slot-note" aria-label="${e(`Recipient ${multi.at} of ${multi.count}`)}"><span aria-hidden="true">☰</span> Recipient <b>${multi.at}</b> of <b>${multi.count}</b></p>` : '';
    const backPaths=batch && way && !choiceFlow.selections.length ? b('Back','board-flow-paths',{},false,{disabled:sending}).replace('>Back</button>',`>${CHEV_LEFT}<span>Back</span></button>`) : '';
    return `<section class="cm-board-decision cm-choice-flow" id="cm-board-decision" data-choice-id="${e(d.id)}" data-match-id="${e(view.matchId)}" data-flow-status="${step.status}" aria-label="${e(flowName(d) || askOf(d))}"><h2>${source?.name?`<button class="cm-flow-inspect cm-flow-name" type="button" data-action="board-combat-inspect" data-card="${source.cardId}" data-peek-card="${source.cardId}" aria-label="Inspect ${e(source.name)}">${e(source.name)}</button>`:askHtml(flowName(d) || askOf(d))}</h2>${offered?costLine(offered):''}${forRun}${oneNote}${slotNote}
      <div class="cm-board-options">${ready?`<ul class="cm-choice-review">${reviewRows.join('')}</ul>`:choices}</div>
      <div class="cm-decide-actions">${ready?b('Confirm','board-flow-confirm',{revision:String(view.revision),choice:d.id,match:view.matchId,index:String(step.index)},true,{disabled:sending}).replace('>Confirm</button>',`>${CHEV_PATH('M3 8l3 3 7-7')}<span>Confirm</span></button>`):''}${choiceFlow.selections.length || (asksWays && mway)?b('Back','board-flow-back',{},false,{disabled:sending}).replace('>Back</button>',`>${CHEV_LEFT}<span>Back</span></button>`):backPaths}${d.kind!=='priority'?stepBackButton():''}${b('Cancel','board-flow-cancel',{},false,{disabled:sending})}</div></section>`;
  }
  /* What a Replace takes again (manaSwap): the cast or activation in front of the player, with its picks -- from priority, the
     flow's own; for the room's payment question (`choose-cost:<card>` or `choose-cost:<card>:<ability>`, which may be backed out
     of), the last one this board sent for that card, or the bare card if it was sent before this page loaded. */
  function swapSpell(d,step=choiceFlow?CrankChoiceFlow.step(choiceFlow):null) {
    if(!d || (!step && d.kind==='priority'))return null;
    if(d.kind==='priority'){
      const src=step.trail.find(n=>n.kind==='source')?.value ?? actionCard,act=step.trail.find(n=>n.kind==='action')?.value;
      return src!=null && ['cast','activate'].includes(act) ? {cardId:Number(src),act,selections:choiceFlow.selections.slice()} : null;
    }
    if(d.cancel?.way!=='back-out')return null;
    const [kind,card,ability,...more]=String(d.id).split(':'),cardId=Number(card);
    if(kind!=='choose-cost' || more.length || !Number.isFinite(cardId) || (ability!==undefined && !/^\d+$/.test(ability)))return null;
    if(lastFlow?.match===view.matchId && lastFlow.cardId===cardId)return lastFlow;
    return {cardId,act:ability===undefined?'cast':'activate',selections:[]};
  }
  /* A pick's layer, from its flow id (crankmagic-choice-flow.js: ["node", "[key,value]"]): the mana layers are not taken again. */
  const pickKey = id => {try{return String(JSON.parse(JSON.parse(id)[1])[0]);}catch{return '';}};
  const symbolsIn = text => e(text).replace(/\{[^}]+\}/g,symbol=>C.mana(symbol));
  /* PAYING, ON ONE SCREEN (ROB-735; the December 28 playtest: "Paying mana is asked source by source, with no question"). Which mana
     to spend is the player's (AGENTS.md), so nothing is paid unseen: the room's first way -- the one its unasked casts take, the
     least flexible sources first (game/engine/rules/mana.mjs, tapPlans; paymentUnits) -- is shown with the cost, Confirm pays it,
     and Replace on a source changes that source and keeps the rest. Every way shown is one the room offered; nothing here works
     out a payment. Three questions, one panel: what to tap for a cast or an ability (`cost` "mana", each option a whole way), and
     "Pay {2}: choose the mana" (options that are single mana, `picked` the ones chosen; or whole ways in words). */
  const PAY_UNITS=/^(?:unless-mana|play-mana|attack-tax|block-tax):/, PAY_WAYS=/^(?:unless-plan|play-plan):/;
  /* The count is the room's, so no string is sized by it: each symbol is written one at a time, and never a hundred of one color. */
  const manaText = mana => ['W','U','B','R','G','C'].map(k=>{const n=Number(mana?.[k]) || 0; let s=''; for(let i=0;i<n && i<99;i++)s+=`{${k}}`; return s;}).join('');
  /* One option's sources: each {id, name, mana}, then what comes from the pool, and life. `type` is what makes two alike. */
  function payItems(o) {
    const path=o.decisionPath || [],items=[],made={};
    path.forEach((n,i)=>{if(n.kind!=='mana-source')return;const out=path[i+1];
      items.push({id:n.value,name:n.label,mana:out?.kind==='mana'?out.label:'',type:`${n.label}|${out?.label || ''}`});
      for(const [k,v] of Object.entries(out?.mana || {}))made[k]=(made[k] || 0)+v;});
    const spent=o.payment?.mana || {},pool=manaText(Object.fromEntries(Object.entries(spent).map(([k,v])=>[k,Math.max(0,v-(made[k] || 0))])));
    if(pool)items.push({id:null,name:'Your pool',mana:pool,type:`pool|${pool}`});
    if(o.payment?.life>0)items.push({id:null,name:`${o.payment.life} life`,mana:'',type:`life|${o.payment.life}`,life:true});
    return items;
  }
  const countBy = (list,key) => {const m=new Map();for(const x of list)m.set(x[key],(m.get(x[key]) || 0)+1);return m;};
  /* What `list` has more of than `than`, by that key. */
  const beyond = (list,than,key) => {const left=countBy(than,key);return list.filter(x=>{const n=left.get(x[key]) || 0;if(n){left.set(x[key],n-1);return false;}return true;});};
  /* The ways from this one that use one fewer of a source: each {to, items} what comes in instead. For the same newcomers, the way
     that keeps the most of the rest; and never a way that also changes something else, when a smaller change does. */
  function payOthers(ways,from,type,loose=false) {
    const cur=ways[from],best=new Map(),n=cur.filter(x=>x.type===type).length;
    ways.forEach((w,i)=>{
      if(i===from || w.filter(x=>x.type===type).length>=n)return;
      const added=beyond(w,cur,'type'),fresh=beyond(added,beyond(cur,w,'type'),'name'),items=fresh.length?fresh:added;
      if(!items.length)return;
      const key=items.map(x=>x.type).sort().join('+'),kept=cur.length-beyond(cur,w,'type').length;
      if(!best.has(key) || best.get(key).kept<kept)best.set(key,{to:i,items,kept});
    });
    const all=[...best.values()];
    return loose ? all : all.filter(a=>!all.some(b=>b!==a && b.items.length<a.items.length && !beyond(b.items,a.items,'type').length));
  }
  /* Every way the room offered can be reached by Replace; where the small changes alone would leave one out, the larger are listed too. */
  function payReach(ways) {
    const seen=new Set([0]),todo=[0];
    while(todo.length){const at=todo.pop();for(const type of new Set(ways[at].map(x=>x.type)))for(const o of payOthers(ways,at,type))if(!seen.has(o.to)){seen.add(o.to);todo.push(o.to);}}
    return seen.size===ways.length;
  }
  /* The payment question on screen, or null for any other: its cost, its rows, what may replace each, what is left, the answer. */
  function payNow(d) {
    if(!d || d.kind==='priority' || !d.options?.length)return null;
    const id=String(d.id),units=d.mode==='many' && d.min===d.max && PAY_UNITS.test(id);
    const words=!units && d.mode==='one' && PAY_WAYS.test(id);
    if(!units && !words && !(d.mode==='one' && d.cost==='mana' && d.options.every(o=>o.decisionPath?.length && o.taps)))return null;
    const key=`${view.matchId}:${view.revision}:${id}`,fresh=pay?.key!==key;
    if(fresh)pay={key,way:0,open:null};
    if(units){
      if(!picked.length)picked=d.options.slice(0,d.min).map(o=>o.index);
      const item=o=>{const c=findCard(o.cardId),ways=(view.manaSources || []).find(s=>s.cardId===o.cardId)?.ways || [],pool=o.cardId===undefined && /^\{[^}]+\}/.exec(o.label);
        return {id:o.cardId ?? null,index:o.index,name:c?.name && o.label===`Tap ${c.name}`?c.name:pool?'Your pool':o.label,mana:pool?pool[0]:ways.length===1?manaText(ways[0].mana):'',type:o.label};};
      const items=picked.map(i=>d.options.find(o=>o.index===i)).filter(Boolean).map(item);
      const spare=[...new Map(d.options.filter(o=>!picked.includes(o.index)).map(o=>[o.label,o])).values()].map(o=>({to:o.index,items:[item(o)]}));
      return {units,items,cost:`{${d.min}}`,left:Math.max(0,d.min-items.length),others:type=>spare.filter(o=>o.items[0].type!==type),spare,indices:[...picked]};
    }
    const ways=words ? d.options.map(o=>[{id:null,name:o.label,mana:'',type:o.label}]) : d.options.map(payItems);
    /* A source replaced by hand, and the cast taken again: the sources that were left alone are left alone (board-flow-swap). */
    if(fresh && keepPay?.match===view.matchId && Number(id.split(':')[1])===keepPay.cardId){
      const kept=w=>w.filter(x=>keepPay.ids.includes(x.id)).length;
      pay.way=ways.reduce((at,w,i)=>kept(w)>kept(ways[at])?i:at,0);
    }
    const o=d.options[pay.way],loose=!payReach(ways),spent=Object.values(o.payment?.mana || {}).reduce((n,v)=>n+v,0);
    const known=words ? (/^Pay ((?:\{[^}]+\})+)/.exec(d.title)?.[1] || '') : costNow(payCast(d)?.trail,spent,o.payment?.life || 0);
    return {ways,items:ways[pay.way],cost:known || manaText(o.payment?.mana),paying:!known,left:0,others:type=>payOthers(ways,pay.way,type,loose),indices:[o.index]};
  }
  /* The cast or activation a payment question is for, as this board sent it: its picks are shown with the payment. */
  const payCast = d => {const [kind,card]=String(d.id).split(':');return kind==='choose-cost' && lastFlow?.match===view.matchId && lastFlow.cardId===Number(card) && lastFlow.trail ? lastFlow : null;};
  /* The cost as it is paid now: the card's or the ability's own symbols, their generic part what the payment comes to -- so a
     commander's tax, a reduction and X are in it. '' where the board cannot tell: another way to cast, a half, no record. */
  function costNow(trail,spent,life=0) {
    if(!trail)return '';
    const act=trail.find(n=>n.kind==='action')?.value;
    if(trail.some(n=>/^(?:cast:|cost:(?!sacrifice|discard|tap|exile)|extra-mana|via$)/.test(n.key)))return '';
    const own=act==='cast' ? recordOf(findCard(trail.find(n=>n.kind==='source')?.value)?.name || '')?.manaCost
      : String(trail.find(n=>n.key==='ability')?.label || '').split(':')[0];
    if(!own || own.includes('//'))return '';
    const symbols=(own.match(/\{[^}]+\}/g) || []).filter(x=>!['{T}','{Q}'].includes(x)),fixed=symbols.filter(x=>!/^\{(?:\d+|X)\}$/.test(x));
    if(!symbols.length || fixed.some(x=>!/^\{[WUBRGC](?:\/[WUBRGP])*\}$/.test(x)))return '';
    const generic=spent+life/2-fixed.length;
    return generic<0 || !Number.isInteger(generic) ? '' : `${generic || !fixed.length ? `{${generic}}` : ''}${fixed.join('')}`;
  }
  /* A cast or activation at its Confirm, not yet sent: the one way there is to pay it, from the offer's own path. */
  function offerPay(d,step) {
    const act=step.trail.find(n=>n.kind==='action')?.value;
    if(!['cast','activate'].includes(act) || step.trail.some(n=>['cast:free','cost:free-equip'].includes(n.key)))return null;
    const items=payItems({decisionPath:step.trail}),made=items.reduce((n,x)=>n+(x.mana.match(/\{/g) || []).length,0);
    const floating=(players()[view.seat]?.mana || []).some(m=>m.amount>0);
    /* What floats may pay part of it, and the offer does not say how much: the pool is then named, and no cost that could be wrong. */
    const owes=act==='cast' || /\{(?:\d+|[WUBRGCX])/.test(String(step.trail.find(n=>n.key==='ability')?.label || '').split(':')[0]);
    if(floating && owes && !items.length && !step.trail.some(n=>n.key==='payment'))items.push({id:null,name:'Your pool',mana:'',type:'pool'});
    const known=items.length && !floating ? costNow(step.trail,made) : '';
    return {items,cost:known || (floating ? '' : items.map(x=>x.mana).join('')),paying:!known};
  }
  /* A row's Replace may also mean tapping by hand (ROB-672): there is an untapped source the room's ways do not use -- a Signet,
     a land that hurts. A basic they leave out changes nothing. */
  function handSources(d,items,ways) {
    if(!swapSpell(d))return [];
    const used=new Set(ways.flat().map(x=>x.name)),mine=new Set(items.map(x=>x.id));
    return (view.manaSources || []).filter(s=>s.ready && !s.tapped && !BASIC_MANA[s.name] && !used.has(s.name) && !mine.has(s.cardId));
  }
  /* "Paying" where only the mana spent is known, never the cost it may differ from ({G}{R} spent on {1}{G}). */
  const costLine = ({cost,left=null,paying=false}) => cost ? `<p class="cm-flow-cost" aria-label="${e(`${paying?'Paying':'Cost'} ${cost}${left===null?'':left?`, {${left}} left to pay`:', paid in full'}`)}"><span>${paying?'Paying':'Cost'}</span>${symbolsIn(cost)}${left===null?'':left?`<span class="is-left">${symbolsIn(`{${left}}`)} left</span>`:'<b aria-hidden="true">✓</b>'}</p>` : '';
  const payThumb = x => {const c=x.id===null?null:findCard(x.id);return c?.name?`<img class="cm-flow-thumb" src="${e(pictureOf(c.name,c))}" alt="" data-fallback-name="${e(c.name)}">`:'';};
  /* The rows, one a kind of source (×2 for two alike), each ending in Replace only where replacing changes something. */
  function payRows(d,items,p=null) {
    const swapKey=`${d.id}:${view.revision}`,hand=handSources(d,items,p?.ways || [items]),kinds=new Map();
    for(const x of items){if(!kinds.has(x.type))kinds.set(x.type,[]);kinds.get(x.type).push(x);}
    const words=x=>`${x.name}${x.mana?` ${x.mana}`:''}`;
    const choice=o=>`<button type="button" class="v-button cm-flow-option${o.items.length>1?' is-several':''}" data-action="board-pay-with" data-swap-key="${e(swapKey)}" data-to="${o.to}"${o.items[0].id!==null?` data-peek-card="${o.items[0].id}"`:''}${sending?' disabled':''}>${o.items.map((x,i)=>{const part=`${payThumb(x)}<span>${e(x.name)}</span>${symbolsIn(x.mana)}`;return o.items.length>1?`<span class="cm-pay-part">${part}${i<o.items.length-1?'<span aria-hidden="true">+</span>':''}</span>`:part;}).join('')}</button>`;
    const rows=[...kinds.values()].map(list=>{
      const x=list[0],others=p?.others(x.type) || [],mine=x.id!==null && !!swapSpell(d),byHand=mine && (others.length>0 || hand.some(s=>s.name!==x.name)),open=!!p && pay.open===x.type;
      const swap=others.length || byHand ? `<button type="button" class="cm-flow-swap" data-action="board-flow-swap" data-swap-key="${e(swapKey)}" data-source="${e(String(x.id))}" data-mana="${e(x.mana)}" data-type="${e(x.type)}"${others.length?` aria-expanded="${open}"`:''} aria-label="${e(`Replace ${words(x)}${others.length?'':': tap other mana instead'}`)}" title="${others.length?'Pay with something else':'Tap other mana instead'}"${sending?' disabled':''}>${SWAP_ICON}<span>Replace</span></button>` : '';
      return `<li data-kind="${x.id===null?(x.life?'life':'mana'):'mana-source'}"${swap?' class="cm-flow-swappable"':''}${x.id===null?'':` data-peek-card="${x.id}"`}>${payThumb(x)}<span>${e(x.name)}${list.length>1?` ×${list.length}`:''}</span>${symbolsIn(x.mana.repeat(list.length))}${swap}</li>`
        +(open ? `<li class="cm-pay-others" role="group" aria-label="${e(`Instead of ${words(x)}`)}">${others.map(choice).join('')}${byHand?`<button type="button" class="v-button cm-flow-option" data-action="board-flow-swap" data-hand="true" data-swap-key="${e(swapKey)}" data-source="${e(String(x.id))}" data-mana="${e(x.mana)}" data-type="${e(x.type)}"${sending?' disabled':''}><span aria-hidden="true">↷</span><span>Tap by hand</span></button>`:''}</li>` : '');
    }).join('');
    /* Fewer picked than are owed (one put back from the table): what may pay the rest. */
    return rows+(p?.left ? `<li class="cm-pay-others" role="group" aria-label="${e(`{${p.left}} left to pay`)}">${p.spare.map(choice).join('')}</li>` : '');
  }
  /* What the way shown asks beside its mana (ROB-730: a pain land's damage, Mana Confluence's life), in the room's words: shown with the
     payment, so nothing is paid that the panel did not name. */
  const payPrice = (d,p) => [...new Set(p.indices.map(i=>d.options.find(o=>o.index===i)?.decisionPath?.find(n=>n.key==='mana-price')?.label).filter(Boolean))];
  function payPanel(d,p) {
    const cast=payCast(d),source=findCard(d.sourceId ?? cast?.cardId ?? (String(d.id).startsWith('choose-cost:')?Number(String(d.id).split(':')[1]):undefined));
    /* What was picked on the way here -- its modes, its targets, its X -- so the one Confirm shows the whole of it. */
    const review=(cast?.trail || []).filter(n=>!['source','action','count'].includes(n.kind) && n.key!=='ability' && !(n.key==='payment-method' && !n.value.length) && !/^(?:mana-|payment$)/.test(n.key));
    const rows=review.map(n=>`<li data-kind="${e(n.kind)}">${payThumb({id:n.kind==='target'?(n.value?.[0]==='object'?n.value[1]:null):n.kind==='card'?n.value:null})}<span>${symbolsIn(n.label)}</span></li>`).join('');
    const surplus=d.options.find(o=>o.index===p.indices[0])?.decisionPath?.find(n=>n.key==='mana-payment'),over=!p.units && surplus?.reviewLabel && surplus.reviewLabel===surplus.label && p.items.some(x=>x.id!==null) && !p.items.some(x=>x.name==='Your pool');
    const back=cast?.selections.length && d.cancel?.way==='back-out' ? b('Back','board-pay-back',{},false,{disabled:sending}).replace('>Back</button>',`>${CHEV_LEFT}<span>Back</span></button>`) : '';
    /* Many kinds of source, or a list open among them: smaller rows, so the panel stays in the window without scrolling. */
    const listed=review.length+new Set(p.items.map(x=>x.type)).size+(pay.open?p.others(pay.open).length+1:p.left?p.spare.length:0),tight=listed>4;
    return `<section class="cm-board-decision cm-choice-flow cm-flow-pay${tight?' is-tight':''}" id="cm-board-decision" data-choice-id="${e(d.id)}" data-match-id="${e(view.matchId)}" data-flow-status="confirm" aria-label="${e(d.title)}"><h2>${source?.name?`<button class="cm-flow-inspect cm-flow-name" type="button" data-action="board-combat-inspect" data-card="${source.cardId}" data-peek-card="${source.cardId}" aria-label="Inspect ${e(source.name)}">${e(source.name)}</button>`:symbolsIn(d.title)}</h2>${costLine(p)}${forRunNote(d)+rewindNote(d)}
      <div class="cm-board-options"><ul class="cm-choice-review">${rows}${payPrice(d,p).map(w=>`<li data-kind="cost"><span>${symbolsIn(w)}</span></li>`).join('')}${payRows(d,p.items,p)}${over?`<li data-kind="mana"><span>Pay</span>${symbolsIn(surplus.reviewLabel)}</li>`:''}</ul></div>
      <div class="cm-decide-actions">${b('Confirm','board-flow-confirm',{revision:String(view.revision),choice:d.id,match:view.matchId},true,{disabled:sending || p.left>0}).replace('>Confirm</button>',`>${CHEV_PATH('M3 8l3 3 7-7')}<span>Confirm</span></button>`)}${back}${stepBackButton()}${b('Cancel','board-flow-cancel',{},false,{disabled:sending})}</div></section>`;
  }
  /* A cast or activation with nothing left to pick but its payment, and more than one way to pay (the offer says so): taken to the
     room at once, so the panel with the cost, the suggested sources and Confirm is the first the player sees, not an empty Confirm
     before it. Nothing is tapped or paid by this: the room asks how, and Cancel backs out (`cancel.way` "back-out", CR 601.2). The
     words are the only place the offer says it has several ways. */
  function askPayment() {
    const d=view?.decision;
    if(replaying || !choiceFlow || sending || d?.kind!=='priority')return;
    const step=CrankChoiceFlow.step(choiceFlow),o=step.status==='confirm' && d.options.find(o=>o.index===step.index);
    if(o && ['cast','activate'].includes(o.act) && String(o.detail || '').split(' · ').includes('tapping what you choose'))actions['board-flow-confirm']();
  }
  /* A cast's picks made again, as far as they are still offered; the first that is not stops there. */
  function pickAgain(cardId,act,selections) {
    replaying=true;
    try{beginChoice(cardId,act);}finally{replaying=false;}
    if(!choiceFlow)return false;
    for(const id of selections){const st=CrankChoiceFlow.step(choiceFlow);if(st.status!=='choose' || !st.choices.some(c=>c.id===id))break;choiceFlow=CrankChoiceFlow.select(choiceFlow,id);}
    return true;
  }
  /* While the player taps the mana they want instead (Replace, above): one line where the pass stands at the top of the table
     (actionBar), since passing now would empty the pool -- the source being replaced, the pool as it fills, Cast <card>, and an X.
     Symbols first (AGENTS.md); the words stay whole in the names. A floating selection bar, in the manner of Dropbox Dash's and
     Higgsfield's (the Mobbin references are cited on ROB-672). On a phone it stands above the drawers' tabs instead. */
  function swapBar(where='stage') {
    const s=manaSwap;
    if(!s || !view || s.match!==view.matchId || view.spectator || view.status==='finished' || decisionPopup())return '';
    const mine=view.decision?.kind==='priority',me=players()[view.seat];
    /* Each color's mana as its symbols, up to six; more is one symbol and its count (a large pool stays one short line). */
    const pool=(me?.mana || []).filter(m=>m.amount>0).map(m=>{const n=Math.floor(Number(m.amount)) || 0;return n>6 ? `{${m.color}}×${n}` : `{${m.color}}`.repeat(n);}).join('');
    const verb=s.act==='cast'?'Cast':'Activate',what=`${s.source}${s.mana?` ${s.mana}`:''}`;
    return `<div class="cm-stage-actions is-live cm-mana-swap${where==='phone'?' is-phone':''}" id="cm-mana-swap" role="group" aria-label="${e(`Replacing ${what} for ${s.name}: tap the mana you want`)}">
      <span class="cm-mana-swap-what" title="${e(`Replacing ${what}`)}">${SWAP_ICON}<span>${e(s.source)}</span>${s.mana?symbolsIn(s.mana):''}</span>
      <span class="cm-mana-swap-pool${pool?'':' is-empty'}" role="status" aria-label="${e(pool?`Your pool: ${pool}`:'Your pool is empty: tap mana on your battlefield')}">${pool?symbolsIn(pool):'Tap mana'}</span>
      ${b(`${verb} ${s.name}`,'board-swap-continue',{},true,{disabled:sending || !mine})}<button type="button" class="cm-mana-swap-x" data-action="board-swap-cancel" aria-label="Cancel replacing" title="Cancel"${sending?' disabled':''}>&#x2715;</button></div>`;
  }
  /* DECLARING ATTACKERS, ONE POP-UP (ROB-545; Rob, 2026-11-24: "combine this screen and the next so that it is a nested outline
     view of each card underneath an expand and collapse header for each of the players. Then ... either me selecting the cards on
     the actual table or me selecting from a scrollable row at the bottom of available cards. Actually, let's do that.").
     A header per player the creatures may attack, folding open and shut, carrying the most favorable mark any creature still
     free (or sent there) has against that player (attackOutlook); under it the creatures sent there and the planeswalkers and
     battles that player has, each a target of its own. At the foot, the creatures not yet sent, in a row that scrolls sideways,
     each marked against the selected target: one press sends it there, a press on a sent one brings it back. A press on one of
     your creatures on the table does the same. Nothing is sent to the room until Confirm. */
  const attackKey = o => `${o.defenderId}:${o.planeswalkerId ?? o.battleId ?? ''}`;
  let attackUi = null;
  function attackState(d) {
    const players=[...new Set(d.options.map(o=>o.defenderId))];
    if(attackUi?.choice!==d.id){
      const first=d.options.find(o=>o.planeswalkerId===undefined && o.battleId===undefined) || d.options[0];
      attackUi={choice:d.id,target:first?attackKey(first):null,open:new Set(players.length>3?[first?.defenderId]:players)};
    }
    if(!d.options.some(o=>attackKey(o)===attackUi.target))attackUi.target=d.options[0]?attackKey(d.options[0]):null;
    return attackUi;
  }
  const attackChosen = d => picked.map(i=>d.options.find(o=>o.index===i)).filter(Boolean);
  const attackOptionFor = (d,cardId,key) => d.options.find(o=>o.cardId===cardId && attackKey(o)===key);
  const attackName = id => `${combatName(findCard(id))}${twinMark(id) ? ` ${twinMark(id)}` : ''}`;
  const attackTargetName = key => {const [p,t]=key.split(':');return t ? combatName(findCard(Number(t))) : nameOf(Number(p));};
  /* What keeps Confirm off, in the room's own words where it gives them (rules/combat.mjs: min and max, `requires`, `capped`). */
  function attackProblem(d) {
    const chosen=attackChosen(d),cards=chosen.map(o=>o.cardId);
    if(new Set(cards).size!==cards.length)return "A creature attacks only once.";
    if(chosen.length<d.min)return `${d.min-chosen.length} more must attack.`;
    if(chosen.length>d.max)return `At most ${d.max} can attack.`;
    for(const r of d.requires || [])if(chosen.filter(o=>r.values.includes(o[r.by])).length<r.least)return r.why || "A creature must attack.";
    for(const [pw,most] of Object.entries(d.capped?.most || {}))if(chosen.filter(o=>String(o.planeswalkerId)===pw).length>most)return d.capped.why?.[pw] || "Too many attack that planeswalker.";
    return "";
  }
  function attackDecision(d) {
    const ui=attackState(d),chosen=attackChosen(d),sentCards=new Set(chosen.map(o=>o.cardId));
    const players=[...new Set(d.options.map(o=>o.defenderId))];
    const creatures=[...new Set(d.options.map(o=>o.cardId))];
    /* The best mark at a target: over the options there whose creature is still free or is sent there already. */
    const best=key=>{
      const at=d.options.filter(o=>attackKey(o)===key && (!sentCards.has(o.cardId) || chosen.some(c=>c.index===o.index))).map(attackOutlook).filter(Boolean);
      if(!at.length)return null;
      const top=at.reduce((a,o)=>OUTLOOK_RANK[o.mark]<OUTLOOK_RANK[a.mark]?o:a);
      /* The row carries the best of them (Rob, 2026-11-24), and says whose it is: "nothing can block it" on a player's row,
         said of one flyer, read as said of the player (B10). */
      return at.every(o=>o.mark===top.mark) ? top : {...top,of:top.cardId};
    };
    const thumb=(id,cls='')=>{const c=findCard(id);return `<button type="button" class="cm-attack-inspect${cls}" data-action="board-combat-inspect" data-card="${id}" data-peek-card="${id}" aria-label="Inspect ${e(attackName(id))}">${c?.name && !c.faceDown?`<img class="cm-flow-thumb" src="${e(pictureOf(c.name,c))}" alt="" loading="lazy" data-fallback-name="${e(c.name)}">`:'<i class="cm-combat-back" aria-hidden="true"></i>'}</button>`;};
    const who=id=>{const c=findCard(id);return `${e(combatName(c))}${twinMark(id)?` <small class="cm-attack-twin">${e(twinMark(id))}</small>`:''}`;};
    const pt=id=>{const c=findCard(id);return c?.power!=null?`<b class="cm-attack-pt">${e(c.power)}/${e(c.toughness)}${assignsMark(c)}</b>${kwChips(c)}`:'';};
    const sentRows=key=>chosen.filter(o=>attackKey(o)===key).map(o=>`<li class="cm-attack-sent">${thumb(o.cardId)}<button type="button" class="cm-attack-back" data-action="board-attack-back" data-card="${o.cardId}" aria-label="Bring back ${e(attackName(o.cardId))} (${e(outlookSaid(attackOutlook(o)) || "sent")})"${sending?' disabled':''}><span class="cm-attack-who">${who(o.cardId)}</span>${pt(o.cardId)}${outlookMark(attackOutlook(o))}<span class="cm-attack-x" aria-hidden="true">✕</span></button></li>`).join('');
    const targetButton=(key,label,cls)=>{const n=chosen.filter(o=>attackKey(o)===key).length;return `<button type="button" class="cm-attack-target ${cls}" data-action="board-attack-target" data-target="${e(key)}" aria-pressed="${ui.target===key}"${sending?' disabled':''}>${outlookMark(best(key),{weak:false})}<span class="cm-attack-name">${label}</span><span class="cm-attack-count"${n?'':' hidden'}>⚔ ${n}<span class="cm-sr-only"> sent</span></span></button>`;};
    const groups=players.map(p=>{
      const key=`${p}:`,open=ui.open.has(p),subs=[...new Set(d.options.filter(o=>o.defenderId===p && attackKey(o)!==key).map(attackKey))];
      const hasPlayer=d.options.some(o=>attackKey(o)===key);
      const head=`<div class="cm-attack-head"><button type="button" class="cm-attack-fold" data-action="board-attack-fold" data-defender="${p}" aria-expanded="${open}" aria-controls="cm-attack-body-${p}" aria-label="${open?'Fold':'Open'} ${e(nameOf(p))}">${open?'▾':'▸'}</button>${hasPlayer?targetButton(key,e(nameOf(p)),'is-player'):`<span class="cm-attack-name">${e(nameOf(p))}</span>`}${hasPlayer?`<button type="button" class="v-button compact cm-attack-all" data-action="board-attack-all" data-defender="${p}" aria-label="Attack ${e(nameOf(p))} with every creature that can"${sending?' disabled':''}>⚔ All</button>`:''}</div>`;
      const body=`${hasPlayer?`<ul class="cm-attack-list">${sentRows(key)}</ul>`:''}${subs.map(k=>{const t=Number(k.split(':')[1]);return `<div class="cm-attack-sub"><div class="cm-attack-subhead">${thumb(t,' is-target')}${targetButton(k,e(combatName(findCard(t))),'is-permanent')}</div><ul class="cm-attack-list">${sentRows(k)}</ul></div>`;}).join('')}`;
      return `<section class="cm-attack-group${ui.target?.split(':')[0]===String(p)?' is-current':''}" data-defender="${p}" aria-label="${e(nameOf(p))}">${head}<div class="cm-attack-body" id="cm-attack-body-${p}"${open?'':' hidden'}>${body}</div></section>`;
    }).join('');
    const free=creatures.filter(id=>!sentCards.has(id));
    const targetName=ui.target?attackTargetName(ui.target):'';
    const tiles=free.map(id=>{
      const o=ui.target?attackOptionFor(d,id,ui.target):null,c=findCard(id);
      return `<li class="cm-attack-tile${o?'':' is-unable'}">${thumb(id)}<button type="button" class="cm-attack-send" data-action="board-attack-send" data-card="${id}" aria-label="${o?`Send ${e(attackName(id))}${kwNow(c).length?`, ${e(kwNow(c).join(", "))},`:''} at ${e(targetName)}${attackOutlook(o)?` (${e(outlookSaid(attackOutlook(o)))})`:""}`:`${e(attackName(id))} can't attack ${e(targetName)}`}"${o?'':' aria-disabled="true"'}${sending?' disabled':''}><span class="cm-attack-who">${who(id)}</span>${pt(id)}${o?outlookMark(attackOutlook(o)):'<span class="cm-risk is-none" aria-hidden="true">—</span>'}</button></li>`;
    }).join('');
    const problem=attackProblem(d);
    return `<section class="cm-board-decision cm-choice-flow is-attacking" id="cm-board-decision" data-choice-id="${e(d.id)}" data-match-id="${e(view.matchId)}" aria-label="${e(d.title)}"><h2>${e(d.title)}</h2>${forRunNote(d)}
      <div class="cm-board-options cm-attack-outline" data-zone-scroll="attack-outline">${groups}</div>
      <div class="cm-attack-tray-wrap"><p class="cm-attack-tray-head">${free.length?`<span aria-hidden="true">⤳</span> ${e(targetName)}`:'Every creature is sent'}</p>${free.length?`<ul class="cm-attack-tray" aria-label="Creatures not yet sent; a press sends one at ${e(targetName)}" data-zone-scroll="attack-tray">${tiles}</ul>`:''}</div>
      <div class="cm-board-decision-foot"><span class="cm-attack-tally">⚔ ${chosen.length}<span class="cm-sr-only"> attacking</span></span>${problem?`<span class="cm-attack-problem" role="status">${e(problem)}</span>`:''}${b('Confirm','board-confirm',{},true,{disabled:sending || !!problem})}${chosen.length?b('None','board-attack-none',{},false,{disabled:sending}):''}${stepBackButton()}${b('Cancel','board-flow-cancel',{},false,{disabled:sending})}</div></section>`;
  }
  let stackSelected = null, stackFor = null, landsOpen = null;
  let selected = null, hover = null;   /* Full screen: the card shown large in the side column (picked, and under the pointer) */
  let showing = null, held = null;     /* Show hand: null, "fan" or "held"; the card held up */
  /* Turns that went by while you waited: said for a few seconds, then put away by itself -- nothing to acknowledge (Rob,
     2026-10-09: "I shouldn't have to acknowledge every stage"); the History holds every line. */
  let wentBy = null, wentTimer = null;
  const WENT_MS = 6000;
  let historyOpen = false, historyFilter = "", stepsOpen = false, panelOpen = false, paneShut = false, alsoOpen = false;
  let skipping = null;                 /* Skip to end: the turn being skipped through, or null */
  let yieldPending = null, yieldReady = false; /* ROB-28: a request is not an acknowledged room policy. */
  let preferSaid = null;              /* the way of playing last told to the room: {key, revision} (prefer) */
  /* The Coach: open or not, its thread ({from: "you"|"coach", text} or {divider}), and whether it is "typing". */
  const coach = {open: false, thread: [], typing: false, asked: 0};
  const COACH_PROMPTS = ["What's my best play?", "Who's the threat?", "Plan my next turn", "Explain the stack"];
  /* THE COACH, through the AI door (X13; cloud/ai.mjs `coach`): the table builds what it sees from your seat, and it
     answers in a sentence or three. `shown` is the cards an answer's Show me lights on the board for a few seconds. */
  let coachShown = new Set(), coachShownTimer = null;

  let spectating = false, chatOpen = false, chatUnread = 0, chatStick = true;
  let tableId = null, table = null, view = null, socket = null, status = "idle", retry = 0, retryTimer = null;
  let focus = null, picked = [], amounts = [], sending = false, confirmEnd = false, closedByUs = false;
  const away = new Map();   /* seat number -> until, from the table and from the room's "away" frames */
  const awaySaid = new Map();   /* seat number -> {until, at}: the room's last "away" frame for it, and when it came */
  let attached = false;     /* the table page is showing the board (the board can hold a game with the page elsewhere) */
  /* THE TABLE VIEW'S TWO BARS AND THE THREE CARD SIZES (items 4-6). The bar between the rows shares the tabletop's
     height between the other seats' row and yours -- with two seats side by side, the width between the two boards
     (Rob, 2026-10-09) -- and the bar atop the hand tray is the hand's size. The hand never takes the boards' room (Rob,
     2026-10-09: "Card hand size should never decrease the board size. The user would just scroll down on the window to
     see the full card if it goes below the bottom"): the boards are fitted with room for a hand at the table's card
     size, and a larger hand runs on below them, the board scrolling down to it. The Tools slider is the table's card size; the board's cards and the hand's each
     have their own, on those two bars, and moving Tools sets both to its value (Rob's rule). All of it is remembered
     on this device, as the card size is. */
  /* HOLD PRIORITY AFTER A CAST (Rob, 2026-10-09: "When I play a card to the board from my hand, I don't want to have to
     click a pop-up to resolve it"). The room passes for you once you cast or activate (game/room/room.mjs,
     `passAfterCast`), so it resolves unless someone responds; holding priority instead stays your choice (CR 117.3c),
     from Tools, remembered on this device, and sent with each cast as `hold`. */
  const HOLD_KEY = "cm-board-hold";
  /* SKIP MY PRIORITY IF NO RESPONSE POSSIBLE (Rob, 2026-10-21), beside it: on unless turned off, kept on this device and
     told to the room as the way of playing `askStack` (game/room/room.mjs) -- off, you are asked whenever anything is on
     the stack, a response in hand or not. */
  const SKIP_KEY = "cm-board-skip-empty";
  const skipEmpty = () => stored(SKIP_KEY) !== "off";
  const SCALE_KEY = {board: "cm-board-scale:board", hand: "cm-board-scale:hand"};
  const stored = (k) => {try {return localStorage.getItem(k);} catch {return null;}};
  const keep = (k, v) => {try {localStorage.setItem(k, String(v));} catch {/* applied, not remembered */}};
  const inRange = (v) => {const [lo, hi] = C.cardScaleRange(); return Math.min(hi, Math.max(lo, Math.round(Number(v) || 100)));};
  /* The hand's size while the wheel turns over it: shown at once, kept a moment after the wheel stops (the wheel over your hand, below). */
  let handLive = null, handKeep = null;
  const scaleOf = (scope) => {if (scope === "hand" && handLive !== null) return inRange(handLive); const v = stored(SCALE_KEY[scope]); return v === null ? C.cardScale() : inRange(v);};
  /* FOCUS AND FULL SCREEN'S DIVIDERS (items 15 and 18), remembered on the device like the rest: the seat pane's width,
     past which each tile is a miniature of that seat's board; and the share of the Panel, and of Full screen's side
     column, given to the card above its divider. */
  const PANE_KEY = "cm-board-pane", PANE = [160, 560], MINI_AT = 400;
  /* THE RIGHT PANE, DOCKED (Rob's note 10, 2026-10-11: "it should sit beside it like the left one, its width dragged
     within the same bounds"): beside the mat in Focus, never over it, its width remembered on the
     device; its tabs are Turn Resources (note 9), Panel (the card to read, the stack, the history) and History. */
  const PANELW_KEY = "cm-board-panel-w", PANELW = [180, 560];
  const panelWidth = () => {const raw = stored(PANELW_KEY), v = Number(raw); return raw !== null && v >= PANELW[0] && v <= PANELW[1] ? v : 340;};
  let panelTab = "panel";
  const SPLIT_KEY = {panel: "cm-board-split:panel", side: "cm-board-split:side"}, SPLIT = [0.2, 0.8], SPLIT_AT = {panel: 0.45, side: 0.4};
  /* THE DRAWERS' MODULES, EACH ITS OWN HEIGHT (Rob, 2026-10-26, declaring attackers with the card open: "the card image
     can't be resized and the bottom selection options I can't see to select ... make the height of the modules grab-n-drag
     up and down"): a bar under each module drags its height, and a bar under the card read at the top of Actions drags
     the card's size; both remembered on the device. A module never dragged keeps its own height. */
  const MODH_KEY = "cm-board-module-h", MODH = [80, 1400], DESK_KEY = "cm-board-desk-card", DESK = [90, 360];
  const moduleHeights = () => {try {const v = JSON.parse(stored(MODH_KEY) || "{}"); return v && typeof v === "object" ? v : {};} catch {return {};}};
  const moduleH = (id) => {const v = Number(moduleHeights()[id]); return v >= MODH[0] && v <= MODH[1] ? v : 0;};
  const deskW = () => {const raw = stored(DESK_KEY), v = Number(raw); return raw !== null && v >= DESK[0] && v <= DESK[1] ? v : 150;};
  const paneWidth = () => {const raw = stored(PANE_KEY), v = Number(raw); return raw !== null && v >= PANE[0] && v <= PANE[1] ? v : 270;};
  /* A DRAWER NARROWER THAN ITS CONTENT'S OWN WIDTH (Rob, 2026-10-27, on the Actions wireframes): text and objects wrap first, as the drawer narrows to about the width of the
     default card (DRAWER_FULL); narrower than that, every font and object shrinks in step with it (CSS zoom, --pane-k / --panel-k), down to the drawer's least width. */
  const DRAWER_FULL = 220, drawerK = (w) => Math.max(.5, Math.min(1, w / DRAWER_FULL)).toFixed(3);
  /* the scale is set, and the zoom switched on, only while a drawer is narrower than DRAWER_FULL: a zoom of 1 still moves a layout by a pixel or two */
  function setDrawerK(host, which, w) {
    host.style.setProperty(`--${which}-k`, drawerK(w));
    if (w < DRAWER_FULL) host.dataset[which === "pane" ? "narrowPane" : "narrowPanel"] = "on"; else delete host.dataset[which === "pane" ? "narrowPane" : "narrowPanel"];
  }
  const splitOf = (k) => {const raw = stored(SPLIT_KEY[k]), v = Number(raw); return raw !== null && v >= SPLIT[0] && v <= SPLIT[1] ? v : SPLIT_AT[k];};
  let drawerW = {left: 270, right: 340}, gutter = {left: 310, right: 380};
  /* THE LEFT DRAWER, OPEN OR SHUT, KEPT ON THIS DEVICE (the stabilization plan of 2026-11-19, G1 and G6): a player who shuts it
     is not reopened on the next game, and only their own press of its tab (or the open arrow) changes what is kept -- the
     pop-up putting it away for a moment does not. Never set: open on a desktop, shut on a phone, where it covered the board. */
  const RAIL_KEY = "cm-play-left-drawer";
  const railAtFirst = () => {const kept = stored(RAIL_KEY); return kept === "open" ? true : kept === "shut" ? false : Math.min(innerWidth, innerHeight) > 500;};
  let stageSide = false, stageRail = railAtFirst(), cameraOpen = false, stageError = "";
  /* The hand, put away or shown by its tab (Rob, 2026-10-28). */
  let handHidden = false;
  /* FOCUS IN TWO MODES, STANDARD AND MAX (ROB-697; Rob, 2026-12-25: "I want to clean all that up and redo it clean, where there are two modes, standard and max ...
     When in standard view ... the player's map should not be responsive to the screen size. Instead, the user can adjust their map size by dragging the left and
     right, top and bottom of their map. We do not maintain the aspect ratio"). It replaces ROB-675's rectangle kept as shares of a room between the drawers.
     STANDARD: `matRect` is the mat's rectangle in layout pixels ({x, y, w, h}; CrankStage.flatGeometry says from where) and `c`, the width its cards are sized
     from: the fitted mat's, so a mat drawn out holds more cards at the size they were, and the zoom says how large they are seen. It is the person's: eight handles on its
     edges and corners draw it out, to twice its room each way ("a user could have their board much bigger than the visible size"), two Camera sliders do the same
     for the keyboard, and a double click on an edge or Camera's Reset gives the fitted size back. Set by hand it is kept on this device (MAT_RECT_KEY). With nothing
     kept it is the largest 16:9 that fitted when Focus was first laid out, held from then on in memory: the window and the drawers size it no more.
     MAX (`matMax`), in memory only, from the Table menu: the browser's full screen is asked for, and in Focus the mat is its whole room under the others' row
     ("the container of the player's board plus the other three at the top and small ... maximizes the entire physical screen and takes the browser to full screen
     mode"), at 100% and in the middle while it lasts (`maxCamera` holds the zoom and place it gives back). In 3D it is the full screen and nothing else: the table
     already fills the stage. Leaving the full screen any way (Escape is the browser's own) ends it. */
  const MAT_RECT_KEY = "cm-board-mat-rect-v1", MAT_SIDE_KEY = "cm-board-mat-side-v1", MAT_EDGES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
  let matRect = (() => {try {const r = JSON.parse(stored(MAT_RECT_KEY) || "null"); return r && ["x", "y", "w", "h"].every((k) => Number.isFinite(r[k])) && r.w > 0 && r.h > 0 && r.y >= 0 ? {x: r.x, y: r.y, w: r.w, h: r.h, ...(r.c > 0 ? {c: r.c} : {})} : null;} catch {return null;}})();
  let matMax = false, maxCamera = null;
  try {localStorage.removeItem("cm-board-focus-box-v1");} catch {/* nothing kept */}   /* ROB-675's rectangle, in shares of a room that is gone */
  /* THE DIVIDER BESIDE THE PILES AND HISTORY (ROB-675; Rob, 2026-12-21: "as I stretch the mat width, I want to be able to resize the divider between the right side
     of the 4 stacks in the history pane and the left side of the battlefield and lands"). In Focus the selected mat's two pile columns are a card wide each and the
     History spans them. `matSide` is that side's width as a fraction of the mat's, kept on this device: nothing kept is the two cards it always was, the most is half
     the mat. The piles stay a card wide, centered in their columns; the History takes the width. The drag kind is `matside` (`side` is the drawer's split). */
  let matSide = (() => {const v = Number(stored(MAT_SIDE_KEY)); return v > 0 && v <= .5 ? v : null;})();
  const sideGrid = (host = document.getElementById("cm-board")) => host?.querySelector(".cm-stage-slot .cm-mat[data-fit=focus] > .cm-mat-grid") || null;
  function sideLimits(grid) {
    const gap = parseFloat(getComputedStyle(grid).columnGap) || 0, card = grid.querySelector(".cm-board-pile")?.offsetWidth || 60, width = grid.parentElement.offsetWidth || 1, base = card * 2 + gap;
    return {gap, width, base, most: Math.max(base, width / 2)};
  }
  function fitMatSide(host) {
    const grid = sideGrid(host); if (!grid) return;
    const m = sideLimits(grid), w = matSide ? Math.max(m.base, Math.min(m.most, matSide * m.width)) : m.base, el = grid.querySelector('[data-drag="matside"]');
    if (matSide) grid.style.setProperty("--side-col", `${((w - m.gap) / 2).toFixed(2)}px`); else grid.style.removeProperty("--side-col");
    grid.style.setProperty("--side-gap", `${m.gap}px`); grid.dataset.sideW = String(w);
    if (el) {el.setAttribute("aria-valuemin", String(Math.round(m.base / m.width * 100))); el.setAttribute("aria-valuemax", String(Math.round(m.most / m.width * 100))); el.setAttribute("aria-valuenow", String(Math.round(w / m.width * 100)));}
  }
  function setMatSide(px, {save = true} = {}) {
    const host = document.getElementById("cm-board"), grid = sideGrid(host); if (!grid) return;
    if (px === null) {matSide = null; try {localStorage.removeItem(MAT_SIDE_KEY);} catch {/* nothing kept */}}
    else {const m = sideLimits(grid); matSide = Math.max(m.base, Math.min(m.most, px)) / m.width; if (save) keep(MAT_SIDE_KEY, String(matSide));}
    fitMatSide(host); fitCardRows(host);
  }
  /* Max on or off. Focus's zoom and place are its own while it lasts, and come back after. */
  function maxCameraHold(on) {
    if (on && !maxCamera) {maxCamera = {zoom: camera.zoom, pan: {...(camera.pan || {x: 0, y: 0})}}; camera.zoom = 100; camera.pan = {x: 0, y: 0};}
    else if (!on && maxCamera) {camera.zoom = maxCamera.zoom; camera.pan = maxCamera.pan; maxCamera = null;}
  }
  function setMatMax(on) {
    if (on === matMax) return;
    matMax = on; maxCameraHold(on && mode === "focus");
    /* The full screen is asked of the browser, from the press itself. One that refuses, or says beforehand that it has none (an embedded page, a phone:
       document.fullscreenEnabled), still gets the board filling its window, and is not asked. */
    if (on) {const el = document.documentElement; if (document.fullscreenEnabled !== false && !document.fullscreenElement && el.requestFullscreen) Promise.resolve(el.requestFullscreen({navigationUI: "hide"})).catch(() => {});}
    else leaveFullscreen();
  }
  /* The window symbols everyone knows: one window for maximize, two for restore. The word beside it says which. */
  const maxItem = () => `<button type="button" class="v-button cm-menu-row cm-max-item" data-action="board-max" title="${matMax ? "Leave the full screen: your board at the size you set" : "Your board fills the whole screen"}"><span class="cm-menu-glyph" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">${matMax ? '<rect x="2" y="5.5" width="8.5" height="8.5" rx="1"/><path d="M5.5 5.5V2H14v8.5h-3.5"/>' : '<rect x="2.5" y="2.5" width="11" height="11" rx="1"/><path d="M2.5 5.5h11"/>'}</svg></span><span>${matMax ? "Restore my board" : "Maximize my board"}</span></button>`;
  let tableMenuOpen = false;
  const foldedModules = new Set();
  const HUD_KEY = 'cm-play-hud-scale';
  let hudPreview = null;
  const hudScale = () => hudPreview ?? Math.max(100, Math.min(200, Number(stored(HUD_KEY)) || 100));
  const hudSlider = () => cameraRow("A", "HUD text", hudScale(), {min: 100, max: 200, data: "data-play-hud", name: "HUD text size"});
  function applyHud(host) {if (!host) return; host.style.setProperty('--hud-scale', String(hudScale()/100));host.toggleAttribute('data-hud-large',hudScale()>=150);}
  C.hudTextScale = hudScale;
  /* THE HISTORY'S TEXT SIZE (Rob, 2026-12-23: "Add a font size slider behind an AA where the first 'A' is a much smaller font than
     the current (and the minimum value of the slider)"): one size for the History box, in Focus's mat and in 3D's drawer alike, a
     slider behind AA from 8px -- History's own floor, Rob's word on it (2026-12-23), under the board's 10px -- to 20px. Dragging previews, letting go
     saves, per device. */
  const HISTORY_TEXT_KEY = 'cm-board-history-text', HISTORY_TEXT = [8, 20];   /* History's own floor is 8px (Rob, 2026-12-23: "Make the text floor 8px") */
  let historyTextPreview = null, historyTextOpen = false;
  const historyText = () => historyTextPreview ?? Math.max(HISTORY_TEXT[0], Math.min(HISTORY_TEXT[1], Number(stored(HISTORY_TEXT_KEY)) || 13));
  const applyHistoryText = host => host?.style.setProperty('--history-text', `${historyText()}px`);
  document.addEventListener('input', event => {
    const el = event.target.closest?.('[data-history-text]'); if (!el) return;
    historyTextPreview = Math.max(HISTORY_TEXT[0], Math.min(HISTORY_TEXT[1], Number(el.value) || 13));
    el.setAttribute('aria-valuetext', `${historyTextPreview}px`);
    for (const other of document.querySelectorAll('[data-history-text]')) if (other !== el) other.value = String(historyTextPreview);
    applyHistoryText(document.getElementById('cm-board'));
  });
  /* A press anywhere else, or Escape, puts the slider away (what it set stays). */
  const shutHistorySize = () => {historyTextOpen = false; document.getElementById('cm-history-size-pop')?.remove(); for (const aa of document.querySelectorAll('.cm-history-aa[aria-expanded="true"]')) aa.setAttribute('aria-expanded', 'false');};
  document.addEventListener('pointerdown', event => {if (historyTextOpen && !event.target.closest?.('#cm-history-size-pop, .cm-history-aa')) shutHistorySize();}, true);
  document.addEventListener('keydown', event => {if (historyTextOpen && event.key === 'Escape' && event.target.closest?.('#cm-history-size-pop')) {const where = historyTextOpen; shutHistorySize(); document.querySelector(`.cm-history-aa[data-history-where="${where}"]`)?.focus({preventScroll:true});}});
  document.addEventListener('change', event => {
    const el = event.target.closest?.('[data-history-text]'); if (!el) return;
    keep(HISTORY_TEXT_KEY, historyText()); historyTextPreview = null;
    applyHistoryText(document.getElementById('cm-board'));
  });
  document.addEventListener('input', event => {
    const el = event.target.closest?.('[data-play-hud]'); if (!el) return;
    hudPreview = Math.max(100, Math.min(200, Number(el.value) || 100));
    el.setAttribute('aria-valuetext', `${hudPreview}%`); el.parentElement.querySelector('output').textContent = `${hudPreview}%`;
    applyHud(document.getElementById('cm-board'));fit();
  });
  document.addEventListener('input',event=>{const el=event.target.closest?.('[data-board-spacing]');if(!el)return;spacingPreview=Math.max(-70,Math.min(20,Number(el.value)||0));el.setAttribute('aria-valuetext',`${spacingPreview}%`);el.parentElement.querySelector('output').textContent=`${spacingPreview}%`;applySpacing(document.getElementById('cm-board'));fit();});
  document.addEventListener('change',event=>{const el=event.target.closest?.('[data-board-spacing]');if(!el)return;keep('cm-board-spacing',spacingPreview ?? Number(el.value));spacingPreview=null;});
  document.addEventListener('change', event => {
    const el = event.target.closest?.('[data-play-hud]'); if (!el) return;
    keep(HUD_KEY, Math.max(100, Math.min(200, Number(el.value) || 100))); hudPreview = null;
    applyHud(document.getElementById('cm-board'));fit();
  });
  let paneEditing = false, paneSaving = false;
  const PANE_MODULES = [["history", "History"], ["coach", "AI Coach"], ["counter", "Counter-Intel"], ["resources", "Resources"], ["mana", "Mana Pool"], ["stack", "On the Stack"], ["inspect", "Card Preview"], ["table", "Vitals"], ["recommended", "Recommended Actions"], ["chat", "Chat"], ["actions", "Actions"]];
  /* Mana Pool and Resources are on by default (Rob, 2026-10-29; Luke's playtest: he added both just to see what a Pathway made).
     A layout a person saved keeps what they chose; this is the layout of anyone who has not saved one. */
  const DEFAULT_MODULES = ["stack", "mana", "resources", "history", "chat", "coach"];
  // Preferences travel in the existing account library. Never apply a previous account's layout.
  function paneLayout() {
    const saved = C.state.preferences?.play?.sidePane, fallback = {left:["actions"], right:[...DEFAULT_MODULES]};
    if (saved?.owner !== (C.signedInAs?.() || null)) return fallback;
    const raw = saved.version === 1 ? {left:[],right:saved.modules} : saved.version === 2 ? saved : fallback;
    const seen = new Set(["actions"]), clean = ids => (Array.isArray(ids) ? ids : []).filter(id => {
      if (seen.has(id) || !PANE_MODULES.some(([key]) => key === id)) return false;
      seen.add(id); return true;
    });
    /* THE TABLE'S CHAT IS A DEFAULT MODULE (Rob, 2026-10-28): a layout saved before it existed gets it once, at the foot of the right drawer; a layout saved since keeps what the person chose. */
    const left = clean(raw.left), right = clean(raw.right);
    if (!saved.chatOffered && !left.includes("chat") && !right.includes("chat")) right.push("chat");
    return {left:["actions", ...left], right};
  }
  const paneModules = (side="right") => paneLayout()[side];
  async function savePaneModules(modules, side="right") {
    if (paneSaving) return false;
    paneSaving = true;
    try {
      const play = C.state.preferences?.play || {}, layout = Array.isArray(modules) ? {...paneLayout(), [side]:modules} : modules;
      await C.commit({type: "preferences", values: {play: {...play, sidePane: {version: 2, owner: C.signedInAs?.() || null, ...layout, chatOffered: true}}}}, {renderView: false});
      C.notice("Drawer layout saved. Signed-in layouts sync with your cloud library.");
      return true;
    } catch (error) {C.notice(`Drawer layout was not saved: ${error.message}`, true);return false;}
    finally {paneSaving = false; draw();}
  }
  /* The tabletop's cards and zoom go to 200% (Rob, 2026-10-21: "I should be able to increase card size more. It's ok if
     there's overlap. Increase the zoom to 200%"): past the fit, cards overlap and the table runs past the window's edges. */
  const CAMERA_MAX = 200;
  /* The least the zoom goes: 60% over a 3D table; 10% in Focus, where a mat drawn out to twice its room is brought back into sight by it (ROB-697; Rob,
     2026-12-25: "zoom out until as far as they want, which could make that very large board then very tiny"). The one kept zoom serves both views. */
  const zoomLeast = () => (stageEnabled() ? 60 : globalThis.CrankStage?.FLAT_ZOOM?.[0] ?? 10);
  let spacingPreview=null;
  const spacing = () => spacingPreview ?? Math.max(-70,Math.min(20,Number(stored('cm-board-spacing')) || 0));
  function applySpacing(host) {if(host)host.style.setProperty('--card-space',String(spacing()/100));}
  /* TILT, 0 TO 90, THE TABLE'S ANGLE TO THE SCENE'S FLOOR (Rob, 2026-10-26: "tilt the table from 0 degrees to 90 degrees ...
     0 degrees should have no angle to the floor. 90 degrees should be perpendicular to the floor"; 2026-10-27: "I want true 0
     degree angle to the slope of the floor that it sits on ... the measured angle of the floor in the video"). At 0 the boards
     lie at the slope a filmed room's floor was seen at (CrankStage.floorTilt; one number for every landscape since the rooms
     went, ROB-705). At 90 they stand up facing you, seen straight on. Between, the camera tilts in step. Kept as v4: v3 was measured from the 45 degrees.
     THE ANGLE 3D OPENS AT (ROB-674; Rob, 2026-12-21: "I want the default angle in the 3D view to be the angle observed in
     the screenshot provided"): 52, nearer straight down than the 40 it was; a whole card lying on the far side is then about
     as tall as it is wide, as in his reference (1.05; 0.89 at 40). Kept as v5: every device that ever moved the slider has an
     angle under v4 and would never see a new default, so a v4 angle is dropped once. */
  const TILT_MAX = 90, TILT_SEATED = 45, TILT_KEY = "cm-board-tilt-v5", TILT_DEFAULT = 52;
  const tiltStored = () => {const kept = stored(TILT_KEY), n = kept !== null ? Number(kept) : TILT_DEFAULT; return Math.max(0, Math.min(TILT_MAX, Number.isFinite(n) ? n : TILT_DEFAULT));};
  const camera = {cards: Math.max(70, Math.min(CAMERA_MAX, Number(stored("cm-stage-card-size-v2")) || 100)), tilt: tiltStored(), zoom: Math.max(10, Math.min(CAMERA_MAX, Number(stored("cm-board-zoom-v2")) || 100))};
  /* Where the 3D camera looks across the table, moved by dragging a mat (plane pixels from the table's center, y toward
     you). Kept for the visit only: ⌖ Center in Camera puts it back. */
  camera.pan = {x: 0, y: 0};
  /* The background drawn: the table's or this device's kept one, or the default for a device that has kept none (CrankStage.backgroundOf; the landscape since ROB-682). */
  let backgroundPreview = null;
  const keptBackground = () => backgroundPreview ?? (table?.appearance?.background || appearance.background);
  const backdropId = () => {const kept = keptBackground(); return globalThis.CrankStage?.backgroundOf?.(kept)?.id ?? kept;};
  const cameraTilt = () => (TILT_MAX - camera.tilt) * (globalThis.CrankStage?.floorTilt?.(backdropId()) ?? TILT_SEATED) / TILT_MAX;
  /* How much longer the table runs on your side (Ctrl/⌘ + drag), a share of its resting length; kept on this device
     (CrankStage.geometry's `reach`). `stretch` is the drag under way, `stageGeom` the geometry the stage last drew. */
  const REACH_KEY = "cm-stage-reach-v1";
  camera.reach = Math.max(0, Math.min(1, Number(stored(REACH_KEY)) || 0));
  /* THE PLAYABLE AREA ON A LANDSCAPE (ROB-700; Rob, 2026-12-25: "we should add a slider in camera. For playable area"): a percent of today's, kept on this
     device (CrankStage.geometry's `area`, AREA its least, today's and most). In Max it is the most while Max lasts, and what is kept is what Restore gives back
     (Rob, the same day: "Maximize this mat should now, with our changes, go to max playable area ... we should still be able to see the opponent's boards";
     and, asked whether Maximize in 3D does both that and the full screen: "Yes, both"). */
  const AREA_KEY = "cm-board-area-v1", areaRange = () => globalThis.CrankStage?.AREA || [70, 100, 200];
  camera.area = (() => {const [lo, at, hi] = areaRange(), kept = stored(AREA_KEY), n = kept === null ? at : Number(kept); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : at;})();
  /* THE OPPONENTS' BOARDS AND THE CARDS ON THEM (ROB-777; Rob, 2026-12-29: "Need an option in Camera to 'Increase Opponent Boards' and Increase Opponent Cards
     sizes"): two percents of today's, in 3D and in Focus, kept on this device. CrankStage says how large each may be in this window (`others`); what is kept
     is what was asked for, so a larger window gives it back. */
  const FOE_BOARDS_KEY = "cm-board-opponents-v1", FOE_CARDS_KEY = "cm-board-opponent-cards-v1", OTHERS_KEYS = {boards: FOE_BOARDS_KEY, foes: FOE_CARDS_KEY}, othersRange = () => {const o = globalThis.CrankStage?.OTHERS; return [o?.least || 100, o?.most || 500];};
  for (const k of Object.keys(OTHERS_KEYS)) {const [lo, hi] = othersRange(); camera[k] = Math.max(lo, Math.min(hi, Number(stored(OTHERS_KEYS[k])) || lo));}
  /* A slider's least, most and value: what the stage gives. A larger card asks for a board its rows stand in, so the boards' least rises with it. */
  function othersOf(k) {
    const o = stageGeom?.others, share = (n, of) => Math.max(100, Math.floor(n / of * 100 + .01));
    if (!o) return [100, 100, 100];
    const most = Math.min(othersRange()[1], k === "boards" ? share(o.most, o.rest) : share(o.cardMost, o.cardRest));
    return k === "boards" ? [Math.min(most, share(o.least, o.rest)), most, Math.min(most, Math.round(o.height / o.rest * 100))] : [100, most, Math.min(most, Math.round(o.card / o.cardRest * 100))];
  }
  const areaNow = () => (matMax ? areaRange()[2] : camera.area);
  let stretch = null, stageGeom = null;
  /* What the four corner handles hold: the table's corners, or on a landscape (no table: the plane's corners are open
     grass with nothing there to take hold of) the corners of your own side. */
  const cornerQuad = () => (stageGeom?.land ? stageGeom.front.quad : stageGeom?.quad);
  /* THE 3D VIEW'S HUD AND FUNCTIONS ARE EVERY VIEW'S (Rob, 2026-10-28: "Make Table and Focus HUD and all the functionality we have in 3D exactly the same in both of
     those views also, except for the canvas"; the Table view went with ROB-673): Focus is the same stage -- the ribbon, the turn box, the action pop-up, the drawers, the hand's fan, the
     camera's zoom and pan -- on a flat ground, drawn by CrankStage without its canvas (`flat`). `hud()` is that stage, `stageEnabled()` the canvas under it. */
  const hud = () => !phone();
  const stageEnabled = () => mode === "full" && !phone();
  const moduleSide = id => !phone() ? ["left","right"].find(side => paneModules(side).includes(id)) : undefined;
  const openModuleDrawer = id => {const side=moduleSide(id); if(side === "left") stageRail=true; if(side === "right") {stageSide=true;chatOpen=false;}};
  const handStarts = new Map();
  /* How many hand cards the fan shows before it pages (fitFan measures it; 7 at the least, as it always was). */
  let handFit = 7;
  /* A BACKGROUND KEPT BEFORE THE LANDSCAPE GOES TO THE LANDSCAPE, ONCE (ROB-698; Rob, 2026-12-25, asked "Should old saved backgrounds switch to the landscape
     automatically?": "Yes, switch them"). A room picked on this browser before the landscape was the default (ROB-682) was still read here, so that browser never
     saw the landscape. Once per browser, a kept background that is not a landscape -- a room, or one no longer offered -- is forgotten, and 3D opens on the
     default. The mark is kept from then on; a kept landscape is left as it is. Since ROB-705 there are no rooms to pick, and a room still kept on a browser
     that already has the mark is drawn as the default (CrankStage.backgroundOf). Without the stage's catalog, or a browser that keeps nothing, nothing is done. */
  /* The mark is not a setting: Restore Play defaults (ROB-699, crankmagic-settings-play.js) forgets the kept background and leaves the mark. */
  const BACKGROUND_SWITCHED_KEY = "cm-stage-background-switched";
  (() => {
    const list = globalThis.CrankStage?.appearances?.backgrounds;
    if (!list || stored(BACKGROUND_SWITCHED_KEY)) return;
    const kept = stored("cm-stage-background");
    try {
      if (kept !== null && !list.find((x) => x.id === kept)?.land) localStorage.removeItem("cm-stage-background");
      localStorage.setItem(BACKGROUND_SWITCHED_KEY, "1");
    } catch {/* a browser that keeps nothing has no old choice to switch */}
  })();
  const appearance = {background: stored("cm-stage-background") || ""};
  /* ON A LANDSCAPE YOUR SIDE STARTS AT ITS LONGEST (ROB-681; Rob, 2026-12-22: "an enjoyable, open play surface
     screenwide"). A landscape is a background with no table (CrankStage, LANDS): `landDrawn` is true where one is chosen
     and this device can draw it. With no length kept, your side there runs as far as the camera allows, down under the
     hand; on a table it is the length it always had. One rule, read at every fit (fitStage), so it holds at load, when
     the background changes and after Camera's Reset. A length you set is kept and honored on both, the shortest
     included: "nothing kept" is the absence of the key, not a zero (Ctrl + double-click keeps "0"). `reachSet` also
     remembers a length set on a device that keeps nothing. */
  const landDrawn = () => stageEnabled() && !!globalThis.CrankStage?.backgroundOf?.(backdropId())?.land;
  const reachDefault = () => (landDrawn() ? 1 : 0);
  /* The length a reach of 1 adds, as the stage laid it out (CrankStage.geometry's `reachUnit`): what a length is divided by to make a reach. */
  const reachUnit = (g) => g.reachUnit || g.base;
  let reachSet = false;
  const reachKept = () => reachSet || stored(REACH_KEY) !== null;
  let blockSelected = null, blockAttacker = null, blockPending = null, blockResult = null, blockListOpen = false, blockEpoch = 0;
  // One check in flight: checked echoes the choice ID, but not a draft/request ID.
  const blocking = () => view?.status !== "finished" && view?.decision?.mode === "many" && Array.isArray(view.decision.legalBlocks);
  const blockContext = () => blocking() ? JSON.stringify([view.matchId, view.revision, view.decision.id, view.decision.options, view.decision.legalBlocks,view.decision.blockReasons]) : null;
  const blockKey = () => JSON.stringify([blockContext(), picked]);
  const blockValid = () => blocking() && blockResult?.key === blockKey() && blockResult.ok && blockResult.open && socket?.readyState === 1;
  const ownBlockAttacks = () => view ? combatAttacks().filter(a=>a.defender===view.seat) : [];
  /* SEND WITH ATTACKERS LEFT ALONE (ROB-544; Rob, 2026-11-24: "allow the user to press confirm when there are unconfirmed
     blockers, and any that are unconfirmed are default to not being blocked"). The draft is the blocks the player assigned;
     an attacker nobody was assigned to is not blocked (CR 509.1a: the defending player chooses which creatures block, and
     the player still presses Send). Send waits only for the table's check of the current draft. */
  const canSendBlocks = () => blockValid() && !sending;
  /* The pairs drafted for one attacker, as option objects. */
  const draftFor = id => picked.map(i=>view.decision.options.find(o=>o.index===i)).filter(o=>o?.attackerId===id);
  function checkBlocks() {
    if (!blocking() || blockPending || blockResult?.key === blockKey() || socket?.readyState !== 1) return;
    blockPending = {key: blockKey(), choiceId: view.decision.id};
    socket.send(JSON.stringify({type: "check", choiceId: view.decision.id, indices: [...picked]}));
  }
  function checkedBlocks(frame) {
    if (!blockPending || (frame.choiceId !== undefined && frame.choiceId !== blockPending.choiceId)) return;
    const pending = blockPending; blockPending = null;
    if (pending.key === blockKey()) blockResult = {key: pending.key, ok: frame.ok === true, open: frame.open === true,
      reasons: frame.reasons || [frame.error || "The game could not check these blocks. Try again."], byAttacker:Array.isArray(frame.byAttacker)?frame.byAttacker:[]};
    checkBlocks(); draw();
  }
  function draftBlock(index) {
    if (!blocking() || sending) return;
    const o = view.decision.options.find(o => o.index === index);
    if (!o || !view.decision.legalBlocks.some(b => b.blocker === o.cardId && b.attackers.includes(o.attackerId))) return;
    const removing=picked.includes(index);
    if(removing)picked=picked.filter(i=>i!==index);
    else {
      if(view.decision.exclusiveBy === "cardId")picked=picked.filter(i=>view.decision.options.find(x=>x.index===i)?.cardId!==o.cardId);
      picked=[...picked,index];
    }
    blockResult = null; checkBlocks(); draw();
  }
  let drag = null;          /* a bar being dragged: {kind: "hand"|"pane"|"panel"|"side", x, y, from, per} */
  /* THE TABLE'S SOUND (B8; crankmagic-audio.js): one player for the page, armed by the first press on the board. */
  let audio = null;
  const sound = () => audio || (audio = globalThis.CrankAudio ? CrankAudio.createPlayer({storage: (() => {try {return localStorage;} catch {return null;}})()}) : null);
  const typeLineOf = (c) => {const r = c && c.name ? recordOf(c.name) : null; return (r && (r.typeLine || r.type_line)) || (c.types || []).join(" ");};

  /* ---- the socket ---- */
  function connect() {
    clearTimeout(retryTimer);
    const url = new URL(`/api/tables/${encodeURIComponent(tableId)}/connect`, location.href);
    if (spectating) url.searchParams.set("watch", "1");
    url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    const s = new WebSocket(url);
    blockPending = null; blockResult = null; hist.asking = false;
    socket = s; closedByUs = false; yieldReady = false; status = view ? "reconnecting" : "connecting"; draw();
    s.addEventListener("open", () => {if (socket !== s) return; retry = 0; status = "open"; draw();});
    s.addEventListener("message", (event) => {if (socket === s) receive(event.data);});
    s.addEventListener("close", () => {
      if (socket !== s || closedByUs) return;
      socket = null; status = "reconnecting"; sending = false; yieldPending = null; yieldReady = false; draw();
      retryTimer = setTimeout(connect, Math.min(RETRY_MAX, 1000 * 2 ** retry++));
    });
  }
  function disconnect() {
    closedByUs = true; clearTimeout(retryTimer);
    if (socket) try {socket.close(1000, "leaving the board");} catch {}
    socket = null; status = "idle"; yieldPending = null; yieldReady = false;
  }
  /* What a room's "away" frame says of a seat: dropped, and back by when; or not away (null). */
  function heard(seat, until) {if (until) away.set(seat, until); else away.delete(seat);}
  function receive(data) {
    let frame;
    try {frame = JSON.parse(data);} catch {return;}
    if (frame.type === "view") adopt(frame.view);
    else if (frame.type === "chat" || frame.type === "typing") chatHeard(frame);
    else if (frame.type === "history") heardHistory(frame);
    else if (frame.type === "quit") {C.notice(frame.by ? `${frame.by} ended the game.` : "The game was ended.", false);}
    else if (frame.type === "checked" || (frame.type === "refused" && frame.of === "check")) checkedBlocks(frame);
    else if (frame.type === "receipt") {sending = false; draw();}
    /* A way of playing the room did not take (the AI seats were playing on) is sent again once the game moves (prefer). */
    else if (frame.type === "refused" && frame.of === "prefer") {if (frame.view) adopt(frame.view, true);}
    else if (frame.type === "refused") {sending = false;flowReturn=null;offeredPending=null; if (frame.of === "yield") yieldPending = null; C.notice(frame.error || "The game did not take that.", true); if (frame.view) adopt(frame.view, true); else draw();}
    else if (frame.type === "away") {const seat = Number(String(frame.seatId).slice(1)); awaySaid.set(seat, {until: frame.until, at: performance.now()}); heard(seat, frame.until); draw();}
  }
  /* Newest wins. The room's revision counts decisions; a game ended between them keeps its revision, so an
     equal one is taken too, and a refusal's own view always is. */
  function adopt(next, force = false) {
    if (!force && view && next.revision < view.revision) return;
    const before = view && view.decision && view.decision.id, was = view, priorBlocks = blockContext();
    offeredPending=null;
    /* A spectator's view has no seat: it is read as seat 0's table with nobody being "you" (isYou), and nothing to decide. */
    if (next.spectator === true && (next.seat === null || next.seat === undefined)) next = {...next, seat: 0};
    view = next;
    mergeHistory(next);
    if (was?.revision !== next.revision || was?.matchId !== next.matchId || was?.seat !== next.seat) {choiceFlow=null;allAt=null;allAsk=false;flowPaused=false;targetPage=0;targetReviewing=false;targetCycles.clear();cardMenu=null;firstCardClick=null;document.getElementById("cm-card-menu")?.remove();picked = []; amounts = []; draftRevision = null; actionCard = null;}
    if (inspection?.automatic && was?.revision !== next.revision) inspection = null;
    if (inspection && (was?.matchId !== next.matchId || was?.seat !== next.seat)) inspection = null;
    yieldReady = true;
    if (yieldPending && (next.matchId !== yieldPending.matchId || next.state.turn !== yieldPending.turn ||
        next.status === "finished" || (next.yielding === true) === yieldPending.on)) yieldPending = null;
    /* Whole turns went by since this seat's last view: say which, until the turn moves on or it is put away. */
    const went = globalThis.CrankBoard.turnsWentBy(was, next);
    if (went) {
      wentBy = went;
      clearTimeout(wentTimer);
      wentTimer = setTimeout(() => {if (wentBy === went) {wentBy = null; draw();}}, WENT_MS);
    } else if (wentBy && (next.matchId !== (was && was.matchId) || next.state.turn !== wentBy.now)) wentBy = null;
    listen(was, next);
    motionFor = globalThis.CrankBoard.movedOn(was, next) ? next.revision : null;
    if (was && was.matchId === next.matchId && was.state.turnPlayerId !== next.state.turnPlayerId) turnLit = performance.now();
    if (motionFor !== null && attached) callouts(calloutsFor(was, next));
    plays(was, next);
    if (focus === null) focus = view.seat;
    /* On a phone the board you are looking at is the only one on screen: when you are asked, it is yours. */
    if (phone() && view.decision && view.decision.id !== before) focus = view.seat;
    /* The way chosen for a trigger's copies (trigPath, ROB-711) lasts while they are asked; anything else asked forgets it. */
    {let k=trigKey(view.decision); if (trigPath && trigPath.key !== k) trigPath=null; k=groupKey(view.decision); if (trigShut && trigShut.key !== k) trigShut=null;}
    if ((view.decision && view.decision.id) !== before) {choiceFlow=null;allAt=null;allAsk=false;flowPaused=false;actionCard=null;draftRevision=null;picked = []; amounts = []; sending = false; alsoOpen = false; if(view.decision && view.decision.kind !== "priority") {actionsShut = false;}}
    /* Back from the payment (board-pay-back): the cast's last pick, asked again. */
    if(flowReturn){const r=flowReturn;flowReturn=null;if(view.decision?.kind==='priority' && r.match===view.matchId)pickAgain(r.cardId,r.act,r.selections);}
    if (priorBlocks !== blockContext()) {blockEpoch++; blockAttacker=null;picked = []; blockSelected = null; blockResult = null; blockListOpen = false;}
    // The popup owns its source image; required choices never open an automatic side inspection.
    checkBlocks();
    if (selected !== null && !findCard(selected)) selected = null;
    skip();
    draw();
    fileResult(view);
    prefer();
  }
  /* STOP AT EVERY STEP OF MY TURN (Settings; Rob, 2026-10-11): the person's way of playing, kept with their preferences
     (`play.stepByStep`) and told to the room whenever a view says otherwise. Once for each wish and revision: a refused
     wish's view has the revision it was sent at, so it is sent again only when the game moves on. */
  function prefer() {
    if (!view || view.spectator === true || view.status === "finished" || view.continuing || !socket || socket.readyState !== 1) return;
    const want = (((C.state.preferences || {}).play || {}).stepByStep) === true, ask = !skipEmpty();
    if (want === (view.stepByStep === true) && ask === (view.askStack === true)) return;
    const key = `${view.matchId}:${want}:${ask}`;
    if (preferSaid && preferSaid.key === key && preferSaid.revision >= view.revision) return;
    preferSaid = {key, revision: view.revision};
    socket.send(JSON.stringify({type: "prefer", stepByStep: want, askStack: ask}));
  }
  /* What a view sounds like (B8): the moments between it and the last, then the bed for where the game is. Only while
     the board is on the page and the player has pressed it once; the first view of a game is history. */
  function listen(was, next) {
    const a = audio;
    if (!a || !a.isArmed() || !attached) return;
    const over = next.status === "finished" && was && was.status !== "finished" ? (next.result && next.result.winner === next.seatId ? "won" : "lost") : null;
    for (const slug of CrankAudio.momentsFor(was && was.matchId === next.matchId ? was : null, next, {seat: next.seat, typeLineOf, over})) a.play(slug);
    const bed = CrankAudio.bedFor(next, next.seat);
    if (bed) a.startBgm(bed);
  }
  /* SKIP TO END: your priority is passed for you through the rest of this turn. It stops by itself when the turn
     ends, when anything is on the stack (a spell you may want to answer), or when the room asks you something
     that is not priority -- a decision is never made for you (AGENTS.md). */
  /* ROB-28: only your own Skip to end uses a local loop. Opponent-turn Yield is
     the room's policy, surviving spells and required choices. No optimistic
     toggle: the next authoritative view acknowledges starting or stopping.
     A reconnect reads that policy afresh and never replays an uncertain request. */
  const skipWords = (short = false) => {
    if (skipping === null) return "Skip to end";
    return short ? "Stop skipping" : "Skipping · stop";
  };
  /* A match launched from Dec 28 (ROB-733) says how long its yield lasts: until your own turn (`yieldUntil`), stopping for an
     attack on you, something of yours targeted, or a spell you could answer. One launched before it keeps its words. */
  const yieldsRound = () => view.yieldUntil === "your-turn";
  const yieldWord = () => yieldsRound() ? "Yield until my turn" : "Yield this turn";
  const YIELD_STOPS = "Stops if attacked or targeted";
  const yieldHelp = () => yieldsRound() ? "Yield until my turn passes your priority through every other player's turn, until yours. It stops for you when you are attacked, when you or something of yours is targeted, and for a spell you could answer. You still make every required choice. Stop yielding cannot undo a pass."
    : `Yield this turn passes all your priority for the rest of ${nameOf(view.state.turnPlayerId)}'s turn, including new spells and abilities. You still choose targets, blockers, payments and other required decisions. Stop yielding affects future passes after the room acknowledges it; it cannot undo a pass.`;
  function skipControl(short = false, size = "compact") {
    if (isYou(view.state.turnPlayerId)) return b(skipWords(short), "board-skip", {}, false,
      {cls: `${size}${skipping === null ? "" : " is-on"}`, disabled: view.status === "finished"});
    if (view.status === "finished" || (!view.mayYield && !view.yielding)) return "";
    const active = view.yielding === true, waiting = yieldPending !== null;
    const label = waiting ? (yieldPending.on ? "Requesting yield…" : "Stopping yield…") : active ? "Stop yielding" : yieldWord();
    const detail = status !== "open" || !yieldReady ? "Reconnecting; state unconfirmed" : yieldsRound() ? YIELD_STOPS : active
      ? `${nameOf(view.state.turnPlayerId)} · turn ${view.state.turn}; still choose`
      : "Pass all priority; still choose";
    return `<span class="cm-board-yield-control" data-yield-control title="${e(yieldHelp())}">
      <button type="button" class="v-button ${size}${active ? " is-on" : ""}" data-action="board-skip" aria-pressed="${active}" aria-description="${e(yieldHelp())}"${waiting || !yieldReady || status !== "open" || sending || view.continuing ? " disabled" : ""}>${e(label)}</button>
      <small>${e(detail)}</small></span>`;
  }
  function skip() {
    if (skipping === null) return;
    const d = view.decision;
    if (view.status === "finished" || !isYou(view.state.turnPlayerId) || view.state.turn !== skipping || (d && d.kind !== "priority") || view.state.stack.length) {skipping = null; return;}
    if (d && d.kind === "priority" && !sending) {
      const pass = d.options.find((o) => o.label === "Pass priority");
      if (pass) setTimeout(() => {if (skipping !== null && view.decision === d && !sending) send({indices: [pass.index]});}, 120);
    }
  }

  /* ---- the result, back to the library (M5) ----
     Once the game is over for you (it finished, someone ended it, or you left it), your own seat's result is
     filed under the deck of your library you brought, once, and syncs with your account like the rest of the
     library. Only your own seat, into your own library: a guest's game files into the guest's library, and
     nothing anyone else played ever reaches yours. A timeout or a game ended early is "unfinished" (Rob,
     2026-09-26); a concession is a loss. */
  const filed = new Set();
  let resultEpoch = 0;
  const NO_PERSON = "every person had left the game, so it ended there";  /* game/room/room.mjs NO_PERSON_REASON */
  function outcomeOf(v) {
    const gone = (v.departures || {})[v.seatId];
    if (gone === "conceded") return {outcome: "loss", reason: "conceded"};
    if (gone === "timed-out") return {outcome: "unfinished", reason: "ran out of time"};
    if (v.status !== "finished") return null;
    const r = v.result || {};
    /* From the room's `ending` (ROB-166), this seat's own end: lost by the rules is a loss with its reason; a game ended
       for everyone is unfinished; a draw is a draw. Conceded and timed-out were read above, from the departures. */
    const mine = r.ending && (r.ending.seats || []).find((x) => x.seatId === v.seatId);
    if (mine && mine.outcome === "won") return {outcome: "win", reason: r.reason || ""};
    if (mine && mine.outcome === "lost") return {outcome: "loss", reason: mine.reason || "lost"};
    if (r.ending && r.ending.kind === "ended") return {outcome: "unfinished", reason: "ended early"};
    if (r.ending && r.ending.kind === "draw") return {outcome: "draw", reason: r.reason || ""};
    /* Ended because every person was out (Rob, 2026-10-06): a person still in it here had lost. */
    if (r.reason === NO_PERSON) return {outcome: "loss", reason: (((v.state && v.state.players || [])[v.seat] || {}).health || {}).lossReason || "lost"};
    if (r.endedBy !== undefined || r.reason === "ended early") return {outcome: "unfinished", reason: "ended early"};
    if (r.winner === v.seatId) return {outcome: "win", reason: r.reason || ""};
    return r.winner ? {outcome: "loss", reason: r.reason || ""} : {outcome: "draw", reason: r.reason || ""};
  }
  async function fileResult(v, tries = 0, context = null) {
    context ||= {table,tableId:table?.tableId,matchId:v.matchId,seatId:v.seatId,account:C.signedInAs?.() || null,epoch:resultEpoch};
    const current = () => context.epoch === resultEpoch && tableId === context.tableId && view?.matchId === context.matchId && view?.seatId === context.seatId
      && (!table?.matchId || table.matchId === context.matchId) && (C.signedInAs?.() || null) === context.account;
    const o = outcomeOf(v), t = context.table;
    if (!o || !t || !v.matchId) return;
    const gameId = `game:table:${v.matchId}:${v.seatId}`;
    if (!current()) {filed.delete(gameId);return;}
    if ((filed.has(gameId) && tries === 0) || (C.state.games || []).some(g => g.id === gameId)) return;
    // Reserve while fetching/committing too: duplicate socket views must not race the write.
    filed.add(gameId);
    let record = t.gameRecord;
    const matches = r => r?.schema === "CrankMagicTableResult@1" && r.matchId === v.matchId && r.seatId === v.seatId && r.id === gameId;
    try {
      if (!matches(record)) {
        const fresh = await tableApi().api("GET", tableApi().tableUrl(t.tableId));
        if (!current()) {filed.delete(gameId);return;}
        record = fresh.table?.gameRecord;
      }
      if (!matches(record) && v.resultRecordExpected) {
        // A finished room can arrive before the table alarm settles it. Never date that
        // game with the client clock: wait for the owner's stable server summary.
        if (tries < 8) {setTimeout(() => fileResult(v, tries + 1, context), Math.min(8000, 800 * 2 ** tries)); return;}
        filed.delete(gameId); return;
      }
      if (matches(record)) {
        if (!current()) {filed.delete(gameId);return;}
        const saved=await tableApi().fileResult(record,{account:context.account,tableId:context.tableId,matchId:context.matchId,seatId:context.seatId});
        if(!current()) {filed.delete(gameId);return;}
        if(!saved) {
          if(tries<8) {setTimeout(()=>fileResult(v,tries+1,context),Math.min(8000,800*2**tries));return;}
          filed.delete(gameId);
        }
        return;
      }
      // Legacy tables alone use the client-era mapping. New summaries share the
      // table writer, whose account-bound in-flight identity also deduplicates lobby reads.
      const mine = (t.seats || []).find(s => s.you), source = mine?.source;
      const deck = source && (C.state.decks || []).find(d => d.id === source.deckId && !d.archived);
      if (!deck) {
        filed.delete(gameId);
        if (source) C.notice("This game's result was not filed: the deck you brought is no longer in your library.", true);
        return;
      }
      const ai=v.seats.some(s=>s.pilot==="house"),outcome=o.outcome,reason=o.reason;
      const opponents=(t.seats || []).filter(s=>!s.you && s.occupied!==false && s.deck).map(s=>`${(s.deck.commander || []).join(" + ") || s.deck.name}${s.kind === "ai" ? " · AI" : ` · ${s.name}`}`).join("; ");
      if (!current()) {filed.delete(gameId);return;}
      await C.commit({type:"game",gameId,deckId:deck.id,outcome,playedAt:new Date().toISOString(),pod:v.seats.length,finish:outcome==="win"?1:null,
        turns:v.state?.turn || null,seat:v.seat+1,opponents,notes:`Played in a CrankMagic game${ai?" with AI seats":""}${reason?` · ${reason}`:""}.`,
        table:{schema:"CrankMagicTableResult@1",tableId:t.tableId,matchId:v.matchId,seatId:v.seatId,ai,reason,deckVersion:source.deckVersion}}, {renderView:false});
      if(current())C.notice(`${outcome==="win"?"Your win":outcome==="loss"?"Your loss":outcome==="draw"?"The draw":"This unfinished game"} is filed under ${deck.name}'s record.`);
    } catch (error) {
      if (!current()) {filed.delete(gameId);return;}
      if ((v.resultRecordExpected || error?.retryable) && tries < 8) {setTimeout(() => fileResult(v, tries + 1, context), Math.min(8000, 800 * 2 ** tries)); return;}
      filed.delete(gameId);
      C.notice(`This game's result was not filed: ${error?.message || "the library did not take it"}.`, true);
    }
  }
  function send(payload) {
    if (!socket || socket.readyState !== 1) {C.notice("The board is reconnecting; try again in a moment.", true); return;}
    if (!view || !view.decision) return;
    sending = true;
    const chosen = view.decision.kind === "priority" && payload.indices ? view.decision.options[payload.indices[0]] : null;
    const hold = chosen && (chosen.act === "cast" || chosen.act === "activate") && stored(HOLD_KEY) === "on" ? {hold: true} : {};
    socket.send(JSON.stringify({type: "act", actionId: crypto.randomUUID(), revision: view.revision, kind: "answer", choiceId: view.decision.id, ...payload, ...hold}));
    draw();
  }

  /* ---- reading the view ---- */
  const players = () => (view ? view.state.players : []);
  const seatName = (seatId) => ((view.seats.find((s) => s.seatId === seatId) || {}).name || seatId);
  /* Whether a seat is the person looking: a spectator (Watch, Observe) holds no seat, so nobody is "you" and the board reads as everyone's. */
  const isYou = (i) => !!view && view.spectator !== true && i === view.seat;
  const nameOf = (i) => (isYou(i) ? "You" : (players()[i] || {}).name || `Seat ${i + 1}`);
  /* The game's turn counts every player's; on your own the strip adds which of yours it is (Rob, 2026-10-11: "It says we
     are on turn 3, but I only played one land"). The room counts them (game/room/room.mjs, `yourTurn`). */
  const ordinal = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"}`;
  const departed = (i) => (view.departures || {})[`s${i}`] || null;
  const visibleCards = (p) => Object.values(p.zones).flatMap((z) => z.cards);
  const commanderOf = (p) => visibleCards(p).find((c) => c.commander && c.name) || null;
  /* A commander's damage is kept under its commander key, "<owner seat>:<id>", the same in every zone (CR 903.10a is
     "over the course of the game"), so the seat is the key's own first part -- even while the card is out of sight. A
     key that is a bare object id (a view from before the key) is the visible card's. */
  const keyOf = (c) => c.commanderKey || String(c.cardId);
  function commanderSeat(key) {
    const m = /^(\d+):/.exec(String(key));
    if (m) return Number(m[1]);
    for (const p of players()) for (const zone of Object.values(p.zones)) {
      const card = zone.cards.find((c) => c.commander && keyOf(c) === String(key));
      if (card) return card.owner;
    }
    return null;
  }
  /* A card's color identity and picture: the library's own record when it has one by that name. */
  let records = null;
  /* The library holds only your own cards; everyone else's are found in the card records the app ships
     (C.catalog), so a table of other people's decks is drawn with their pictures rather than a request to Scryfall
     per card -- which a full board sends faster than Scryfall answers, and the ones it refuses draw no picture. */
  function recordOf(name) {
    if (!records) {records = new Map(); for (const c of C.cards()) if (c.name && !records.has(c.name)) records.set(c.name, c);}
    return records.get(name) || (C.catalog && C.catalog.exact(name)) || null;
  }
  const identityOf = (p) => {const c = commanderOf(p), r = c && recordOf(c.name); return WUBRG.filter((x) => ((r && r.colorIdentity) || []).includes(x));};
  /* Seats apart at a glance (the life counter's slices, the tiles, the damage bars): a seat whose commander's first
     color an earlier seat already wears takes its next, and failing all of them a status color no one has. */
  /* A MARKER COLOR CHOSEN WHEN THE GAME WAS MADE (ROB-769) comes first: the table keeps its id for the seat, and it is the seat's color
     everywhere one is drawn. A table where nobody chose sends none, and every seat keeps its commander's color, as before. */
  const markerOf = (i) => {const at = Number(String(view?.seats?.[i]?.seatId ?? `s${i}`).slice(1)), id = (table?.seats || []).find((x) => x && x.seatId === at)?.color; return id && /^[a-z]+$/.test(id) ? id : "";};
  const markerAttrs = (i, style = "") => {const id = markerOf(i); return `${id ? ` data-marker="${id}"` : ""}${id || style ? ` style="${style}${id ? `${style ? ";" : ""}--marker:var(--marker-${id})` : ""}"` : ""}`;};
  const seatColor = (i) => {const id = markerOf(i); return id ? `var(--marker-${id})` : identityColor(i);};
  const identityColor = (i) => {
    const taken = new Set();
    for (const p of players()) {
      const own = identityOf(p).map((x) => `var(--mana-${x})`);
      const pick = own.find((c) => !taken.has(c)) || SEAT_COLORS.find((c) => !taken.has(c)) || SEAT_COLORS[p.playerId % 4];
      if (p.playerId === i) return pick;
      taken.add(pick);
    }
    return SEAT_COLORS[i % 4];
  };
  /* THE CARD BACKS (item 20): Rob's five, tan the universal one, a seat's following its color. */
  const BACKS = {W: "tan", U: "blue", B: "black", R: "red", G: "green"};
  const backOf = (i) => {const m = /--mana-([WUBRG])/.exec(identityColor(i)); return m ? BACKS[m[1]] : "tan";};
  const backStyle = (i) => `--back-img:url(assets/crankmagic/card-back-${backOf(i)}.webp)`;
  function vitals(p, {big = false, button = true} = {}) {
    const h = p.health, from = Object.entries(h.commanderDamage || {}).map(([id, n]) => ({seat: commanderSeat(id), n}));
    const danger = h.life <= 10 || h.poison >= 7 || from.some((f) => f.n >= 15);
    const bars = from.map((f) => `<i class="cm-vitals-bar" style="--fill:${Math.min(1, f.n / 21)};--seat:${f.seat === null ? SEAT_COLORS[0] : seatColor(f.seat)}" title="${e(f.seat === null ? "A commander" : nameOf(f.seat))}: ${f.n} of 21"></i>`).join("");
    /* Poison is read in Table vitals (Rob, 2026-10-27: "Keep poisons in table vitals"), not on every pill; a reader of the
       screen is still told when a seat has some. */
    const inner = `<b>${h.life}</b>${bars}`, cls = `cm-vitals${big ? " is-big" : ""}${danger ? " is-danger" : ""}`;
    const label = `${isYou(p.playerId) ? "You" : p.name}: ${h.life} life${h.poison > 0 ? `, ${h.poison} poison` : ""}`;
    return button ? `<button type="button" class="${cls}" data-action="board-vitals" aria-label="${e(label)}; open Vitals">${inner}</button>`
      : `<span class="${cls}" aria-label="${e(label)}">${inner}</span>`;
  }
  function seatState(p) {
    const flag=seatFlag(p),i=p.playerId;
    if(departed(i) || p.health.status==='lost' || away.get(i))return flag;
    if(flag==='Deciding' || (view.decision && isYou(i)))return 'Deciding';
    return view.state.turnPlayerId===i?(isYou(i)?'Your turn':`${p.name}'s turn`):'Waiting';
  }
  /* A seat's state is a colored dot with its word on hover (Rob, 2026-10-27: "Colored dot with the word on hover"): the key
     picks the color, the word stays in the page for a screen reader and for the suites. */
  const seatStateKey = (word) => word === "Deciding" ? "deciding" : /turn$|^● Active$/.test(word) ? "turn" : word === "Waiting" ? "waiting" : "out";
  function seatHeader(p, {interactive = true,resources=false} = {}) {
    const commander = commanderOf(p), label = seatLabel(p), active = view.state.turnPlayerId === p.playerId;
    const state=seatState(p);
    const initial = (p.name || 'Player').trim()[0] || '?';
    return `<div class="cm-seat-header${active ? ' is-turn' : ''}${p.health.life <= 10 ? ' is-danger' : ''}" data-seat-header="${p.playerId}"${markerAttrs(p.playerId)}>
      <span class="cm-seat-portrait" aria-hidden="true"><span class="cm-seat-initial">${e(initial)}</span>${commander?.name ? `<img src="${e(pictureOf(commander.name))}" alt="" referrerpolicy="no-referrer">` : ""}</span>
      <span class="cm-seat-identity"><strong class="cm-mat-name">${monarchMark(p)}${e(label)}</strong><span class="cm-seat-commander">${e(commander?.name || 'Command zone')}</span></span>
      ${vitals(p, {button:interactive})}${resources?`<span class="cm-seat-resources">${p.mana.reduce((n,m)=>n+m.amount,0)} mana open · land drop ${p.landsPlayed?'used':'available'}</span>`:''}<span class="cm-seat-hand">${p.zones.Hand.count} in hand</span>
      <span class="cm-seat-state${view.state.priorityPlayerId === p.playerId ? ' has-priority' : ''}" data-state="${seatStateKey(state)}"><span class="cm-state-word">${e(state)}</span></span></div>`;
  }
  document.addEventListener('error', event => {if (event.target.matches?.('.cm-seat-portrait img') && !askAgain(event.target)) event.target.remove();}, true);
  /* A card's picture, by its name; for a double-faced permanent whose BACK face is up (the view's `face: "back"`, ROB-207), the
     back of that card: a face's own name draws the front, and the catalog knows a double-faced card only by its front name. */
  /* THE PICTURE MAP (ROB-660; Rob, 2026-12-17: "Some card images aren't loading in the game"). A card with no catalog record
     was one request to Scryfall's API per card on the table; the API answered some of them with a 503, and that picture never
     came. data/card-art.json (tools/build-card-art.mjs) holds, for every card the engine plays, its picture on
     cards.scryfall.io, Scryfall's image host, so the API is off the play path. It is fetched once, as this script loads, long
     before a table's first view; a view drawn before it arrives asks the API, as the board always did. */
  const IMAGE_HOST = "https://cards.scryfall.io/normal/";
  const SCRYFALL_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  let cardArt = null;
  (function loadCardArt() {
    const url = globalThis.CrankAssets && globalThis.CrankAssets.cardArt;
    if (!url || typeof fetch !== "function") return;
    fetch(url, {cache: "default"}).then((r) => (r.ok ? r.json() : null)).then((file) => {
      if (!file || file.schema !== "card-art@1" || !file.cards) return;
      const backs = new Set(file.backs || []), map = new Map();
      for (const [name, img] of Object.entries(file.cards)) map.set(name, {img, side: "front", two: backs.has(name)});
      /* A card with two names is also found by each face's own: the front's draws the front, a double-faced card's back the back. */
      for (const [name, img] of Object.entries(file.cards)) {
        if (!name.includes(" // ")) continue;
        const [front, back] = name.split(" // ");
        if (!map.has(front)) map.set(front, {img, side: "front", two: backs.has(name)});
        if (back && backs.has(name) && !map.has(back)) map.set(back, {img, side: "back", two: true});
      }
      cardArt = {base: file.base || IMAGE_HOST, map};
    }).catch(() => {});
  })();
  /* "<id>?<ts>" to its picture on the image host: graph-payload.js's form, the back face under back/. */
  const hostPicture = (base, img, side) => {
    const [id, ts] = String(img).split("?");
    return SCRYFALL_ID.test(id) ? `${base}${side}/${id[0]}/${id[1]}/${id}.jpg${ts ? `?${ts}` : ""}` : null;
  };
  const artOf = (name, back = false) => {
    const a = cardArt && cardArt.map.get(name);
    if (!a) return null;
    const side = back || a.side === "back" ? "back" : "front";
    return side === "back" && !a.two ? null : hostPicture(cardArt.base, a.img, side);
  };
  /* WHERE A PICTURE IS ASKED FOR FIRST, AND WHERE AGAIN (ROB-670, crankmagic-pictures.js): a release with a Worker draws it from
     this site's /pictures/, which asks Scryfall and keeps the answer; every other address it has -- Scryfall's image host, then
     its API -- is remembered, for a picture that does not come to be asked for there (askAgain, below). */
  const PICTURES = globalThis.CrankPictures || null;
  const preferHost = (...sources) => (PICTURES ? PICTURES.choose(...sources) : sources.find(Boolean) || "");
  function pictureOf(name, card = null) {
    const url = (extra = "", of = name) => `https://api.scryfall.com/cards/named?exact=${encodeURIComponent(of)}${extra}&format=image&version=normal`;
    /* WHAT IT LOOKS LIKE WHEN IT IS NOT ITS CARD (ROB-329, Oko's Elk; the view's `appearance`): the token's picture, by the token's name.
       The card's own name stays on the card; the card's own art is one press away (the card menu's Original). */
    /* WHICH TOKEN (ROB-542; the view's `tokenArt`, and a look's `appearance.art`): the Scryfall printing that is this token --
       a name alone drew a 1/1 Inkling for a 2/1, a colorless 4/4 for a red 5/5 Dragon, a Dinosaur for a Treasure. */
    const printing = (art) => preferHost(hostPicture(IMAGE_HOST, art.scryfallId, art.face === "back" ? "back" : "front"),
      `https://api.scryfall.com/cards/${encodeURIComponent(art.scryfallId)}?format=image&version=normal${art.face === "back" ? "&face=back" : ""}`);
    if (card && card.appearance && card.appearance.art && card.appearance.art.scryfallId) return printing(card.appearance.art);
    if (card && card.appearance && card.appearance.token) return preferHost(url("", card.appearance.token));
    if (card && card.tokenArt && card.tokenArt.scryfallId) return printing(card.tokenArt);
    if (card && card.face === "back") return preferHost(artOf(name, true), url("&face=back"));
    /* The library's or the catalog's record first: it is the printing the reader holds, and already on the image host. */
    const r = recordOf(name);
    if (r && r.image && !/^https:\/\/api\.scryfall\.com\//.test(r.image)) return preferHost(r.image, artOf(name), url());
    return preferHost(artOf(name), (r && r.image) || url());
  }
  /* ...and said in the card's label: "looks like a 3/3 green Elk" (the view's `appearance`). */
  const COLOR_NAMES = {W: "white", U: "blue", B: "black", R: "red", G: "green"};
  const lookWords = (a) => `looks like a ${a.power}/${a.toughness} ${(a.colors || []).length ? a.colors.map((x) => COLOR_NAMES[x] || x).join(" and ") : "colorless"} ${a.token}`;
  const optionsFor = (cardId) => (view.decision ? view.decision.options.filter((o) => o.cardId === cardId || o.preparedFrom === cardId) : []);
  /* A card shown to be READ -- the Panel's and Full screen's column (pick), the pop-up (peek), Card zoom (zoom) -- is
     drawn upright, a tapped one with a small Tapped mark (Rob, 2026-09-30, item 17); on the mat it lies sideways. */
  const UPRIGHT = new Set(["pick", "peek", "zoom"]);
  /* IN COMBAT (the accessibility pass): what a card is doing in the combat on the table (the view's own combat, which
     is public), in the words its label and its mark say it -- attacking whom, blocked; blocking which. */
  const cardWord = (id) => {const c = findCard(id); return c && c.name ? c.name : "a face-down creature";};
  function combatOf(c) {
    const fight = view.state.combat, words = [];
    for (const a of (fight && fight.attacks) || []) {
      if (a.attacker === c.cardId) words.push({mark: "attacking", said: `attacking ${a.planeswalker !== undefined ? cardWord(a.planeswalker) : a.defender === view.seat ? "you" : nameOf(a.defender)}${a.blocked ? ", blocked" : ""}`});
      if ((a.blockers || []).includes(c.cardId)) words.push({mark: "blocking", said: `blocking ${cardWord(a.attacker)}`});
    }
    return words;
  }
  /* Battlefield storage is grouped by owner in CrankRoomView@1. Placement and counts are by
     current controller; ownership references never become a second playable object. */
  const battlefieldCards = () => players().flatMap(p => p.zones.Battlefield.cards);
  const controlledCards = (seat) => battlefieldCards().filter(c => c.controller === seat);
  const foreignControl = (c) => Number.isInteger(c.owner) && Number.isInteger(c.controller) && c.owner !== c.controller;
  /* ATTACHED CARDS RIDE WITH THEIR PERMANENT (ROB-555; Rob, 2026-11-25: "move the equipment card to be offset underneath the card
     it's attached to, offset to the top right, so that we can see the card's name above the card that is attached to. And then on
     hover on that part of the card, you can see the full card in front"). The room's `attachments` on a battlefield permanent name
     what is attached to it; each of those leaves its own row and is drawn behind its host, stepped up and to the right, whoever
     controls it (an Aura on another player's creature lies on that creature, as at a table). What is attached to an attachment
     rides in the same pile. */
  const riders = (c, seen = new Set([c.cardId])) => (c.attachments || []).flatMap((id) => {
    const a = seen.has(id) ? null : battlefieldCards().find((x) => x.cardId === id);
    if (!a) return [];
    seen.add(id);
    return [a, ...riders(a, seen)];
  });
  const ridingIds = () => {const all = battlefieldCards(), here = new Set(all.map((c) => c.cardId)); return new Set(all.flatMap((c) => (c.attachments || []).filter((id) => here.has(id) && id !== c.cardId)));};
  function withRiders(c, html) {
    const list = riders(c);
    if (!list.length) return html;
    /* each step shows the rider's name line; a tall pile shares .45 of a card's width upward rather than growing the row without end */
    const up = Math.min(.2, .45 / list.length), right = Math.min(.12, .3 / list.length);
    return `<span class="cm-attach-group" data-attach-host="${c.cardId}" style="--att:${list.length};--att-up:${up.toFixed(3)};--att-right:${right.toFixed(3)}">${html}${list.map((a, k) => `<span class="cm-attached" data-attached="${a.cardId}" style="--i:${k + 1}">${card(a, {where: "attached", host: c})}</span>`).join("")}</span>`;
  }
  const controlName = (c) => c.faceDown ? "Face-down card" : c.name || "Unnamed permanent";
  const controlSummary = (c) => `Controlled by ${nameOf(c.controller)} · Owned by ${nameOf(c.owner)}`;
  function controlGhost(c) {
    const name = controlName(c);
    return `<button type="button" id="cm-control-ref-${c.cardId}" class="cm-bcard cm-control-ghost${c.faceDown ? " is-back" : ""}" data-action="board-control-inspect" data-control-card="${c.cardId}" aria-label="${e(`${name}, ownership reference, ${controlSummary(c)}; inspect control details`)}">
      ${!c.faceDown && c.name ? `<img src="${e(pictureOf(c.name, c))}" alt="" draggable="false" loading="lazy" referrerpolicy="no-referrer"><span class="cm-bcard-name">${e(name)}</span>` : ""}
      <span class="cm-control-label">With ${e(nameOf(c.controller))}</span></button>`;
  }
  function controlDetails(c) {
    return `<p><strong>${e(controlName(c))}</strong> · Object #${c.cardId}</p><p>${e(controlSummary(c))}</p><p>Return condition unavailable.</p>`;
  }
  let controlInspection = null;
  function controlPeek(el) {
    document.querySelectorAll('[aria-describedby="cm-control-peek"]').forEach(node => node.removeAttribute("aria-describedby"));
    document.getElementById("cm-control-peek")?.remove();
    if (!el || !view) return;
    const c = battlefieldCards().find(c => c.cardId === Number(el.dataset.controlCard));
    if (!c || !foreignControl(c)) return;
    const div = Object.assign(document.createElement("div"), {id: "cm-control-peek", className: "cm-control-peek"});
    div.setAttribute("role", "tooltip");
    div.innerHTML = controlDetails(c);
    document.body.append(div);
    const r = el.getBoundingClientRect(), box = div.getBoundingClientRect();
    div.style.left = `${Math.max(8, Math.min(r.left, innerWidth - box.width - 8))}px`;
    div.style.top = `${Math.max(8, r.top >= box.height + 16 ? r.top - box.height - 8 : Math.min(r.bottom + 8, innerHeight - box.height - 8))}px`;
    el.setAttribute("aria-describedby", div.id);
  }
  // Public combat only: never read picked/options here or borrow a name from a private zone.
  const combatCard = id => players().flatMap(p => p.zones.Battlefield.cards).find(c => c.cardId === id);
  const combatAttacks = () => view.status === "finished" ? [] : (view.state.combat?.attacks || []).filter(a => combatCard(a.attacker));
  const combatName = c => c?.faceDown ? "Face-down creature" : c?.name || "Unnamed permanent";
  function twinMark(id) {
    const c=combatCard(id);if(!c?.types?.includes("Creature"))return "";
    const twins=battlefieldCards().filter(x=>x.types?.includes("Creature") && combatName(x)===combatName(c)).sort((a,b)=>a.cardId-b.cardId);
    if(twins.length<2)return "";
    let n=twins.findIndex(x=>x.cardId===id)+1,mark="";
    while(n>0){n--;mark=String.fromCharCode(97+n%26)+mark;n=Math.floor(n/26);}
    return mark;
  }
  function combatThumb(id,role,{draft=false}={}) {
    const c=combatCard(id);if(!c)return `<span class="cm-combat-missing">${role==='Attacked permanent'?'Attacked permanent left the battlefield':'Left the battlefield'}</span>`;
    return `<span class="cm-combat-thumb" data-combat-light="${id}" data-peek-card="${id}" ${draft?`data-draft-blocker="${id}"`:`data-combat-role="${role}"`}>
      ${c.name && !c.faceDown ? `<img src="${e(pictureOf(c.name, c))}" alt="${e(combatName(c))}" loading="lazy">` : `<i class="cm-combat-back" aria-label="Face-down creature"></i>`}
      ${twinMark(id)?`<small class="cm-twin-mark">${e(twinMark(id))}</small>`:""}${c.power!=null?`<b class="cm-combat-pt">${e(c.power)}/${e(c.toughness)}${assignsMark(c)}</b>`:""}</span>`;
  }
  function inspectCombatThumb(id,role,{draft=false,label=false}={}) {
    const c=combatCard(id);if(!c)return combatThumb(id,role,{draft});
    return `<button type="button" class="cm-combat-thumb-inspect${label?' is-target':''}" data-action="board-combat-inspect" data-card="${id}" data-combat-light="${id}" aria-label="Inspect ${e(combatName(c))}${twinMark(id)?' '+e(twinMark(id)):''}">${combatThumb(id,role,{draft})}${label?`<span class="cm-combat-permanent-label">${e(combatName(c))}</span>`:''}</button>`;
  }
  function attackerIssues(id) {
    const checked=blockResult?.key===blockKey()?blockResult:null;
    const fromCheck=checked?.byAttacker?.find(x=>x.attackerId===id)?.reasons || [];
    const facts=view.decision?.blockReasons?.find(x=>x.attackerId===id);
    const chosen=picked.map(i=>view.decision?.options.find(o=>o.index===i)).filter(o=>o?.attackerId===id).map(o=>o.cardId);
    return [...fromCheck,...(facts?.refused || []).filter(x=>chosen.includes(x.blockerId)).flatMap(x=>x.reasons || [])];
  }
  /* The table's word on the current draft (ROB-544): the header says only that, never a count of attackers to settle. */
  function blockCheckState() {
    const result=blockResult?.key===blockKey()?blockResult:null;
    if(!result)return {state:"pending",word:"… Checking",why:"Waiting for the game to check these blocks"};
    if(!result.open)return {state:"closed",word:"Not checked",why:"The game could not check these blocks. Press Check again."};
    if(!result.ok)return {state:"refused",word:"✗ Refused",why:"The game refuses these blocks. Change the attacker marked ✗."};
    return {state:"ok",word:"✓ Legal",why:"Stays private until sent"};
  }
  /* WHILE YOU DECLARE BLOCKERS (ROB-544; Rob, 2026-11-24: "the text is being scrunched in the scroll bar ... They can be very
     long"): the attackers are a list read top to bottom, each row whole -- its picture, its name wrapped and never cut, its
     power and toughness, keywords, whom it attacks, and the creatures you assigned to it. A press on a row chooses which
     attacker your next press blocks; nothing here scrolls sideways. Attacks at other seats are listed too, read-only. */
  function blockList(attacks) {
    const check=blockCheckState();
    const rows=attacks.map(a=>{
      const mine=a.defender===view.seat,c=combatCard(a.attacker),issues=mine?attackerIssues(a.attacker):[];
      const selected=mine?draftFor(a.attacker).map(o=>o.cardId):(a.blockers || []).filter(id=>combatCard(id));
      const active=mine && a.attacker===(ownBlockAttacks().find(x=>x.attacker===blockAttacker) || ownBlockAttacks()[0])?.attacker;
      const state=issues.length?"refused":selected.length?"blocked":mine?"open":"public";
      const word=issues.length?"✗ Refused":selected.length?"⛨ Blocked":mine?"— Not blocked":a.blocked?"Blocked":"No blocks confirmed";
      const whom=a.planeswalker!==undefined?inspectCombatThumb(a.planeswalker,'Attacked permanent',{label:true}):`<span>${e(a.defender===view.seat?'You':nameOf(a.defender))}</span>`;
      const facts=[c?.power!=null?`${c.power}/${c.toughness}`:'',...(c?.keywords || [])].filter(Boolean).join(' · ');
      const said=`${combatName(c)}${twinMark(a.attacker)?' '+twinMark(a.attacker):''}: ${word.replace(/^[^A-Za-z]+/,'')}${selected.length?' by '+selected.map(id=>combatName(combatCard(id))).join(', '):''}${issues.length?'. '+issues.join('; '):''}`;
      return `<li class="cm-combat-row cm-block-row is-${state}${active?' is-active':''}" data-combat-attacker="${a.attacker}" data-combat-defender="${a.defender}" data-combat-target="${a.planeswalker ?? `seat:${a.defender}`}"><div class="cm-combat-tile" data-attacker="${a.attacker}"><button type="button" class="cm-combat-open" data-action="${mine?'board-block-attacker':'board-combat-inspect'}" data-attacker="${a.attacker}" data-card="${a.attacker}" data-combat-light="${a.attacker}"${active?' aria-current="true"':''} aria-label="${e(said)}"${sending && mine?' disabled':''}></button>
        <span class="cm-block-row-card">${inspectCombatThumb(a.attacker,'Attacker')}</span><span class="cm-block-row-text"><strong class="cm-block-row-name">${e(combatName(c))}</strong>${facts?`<small>${e(facts)}</small>`:''}<span class="cm-combat-relation"><span aria-hidden="true">→</span>${whom}</span></span>
        <span class="cm-block-row-side"><strong class="cm-combat-state">${e(word)}</strong><span class="cm-combat-blocks">${selected.map(id=>inspectCombatThumb(id,'Blocker',{draft:mine})).join('')}${!mine && a.blocked && !selected.length?'<span class="cm-combat-empty">Blocked · no blockers remain</span>':''}</span></span>
        ${issues.length?`<small class="cm-combat-reason">${e(issues[0])}</small>`:''}</div></li>`;
    }).join('');
    const key=`${view.matchId}:${view.state.turnId || view.state.turn}:${attacks.map(a=>a.attacker).join(',')}`;
    return `<section class="cm-combat cm-r4-combat is-draft" aria-label="Attackers" data-wf="W05"><header><strong>Combat · blocks</strong><span role="status" class="is-${check.state}" title="${e(check.why)}">${e(check.word)}</span></header><ul class="cm-combat-groups" data-combat-key="${e(key)}" tabindex="-1" aria-label="Attackers" data-wf="W06">${rows}</ul></section>`;
  }
  function combatStrip() {
    const attacks=combatAttacks();if(!attacks.length)return "";
    if(blocking())return blockList(attacks);
    const status="Confirmed assignments";
    const tiles=attacks.map(a=>{
      const selected=(a.blockers || []).filter(id=>combatCard(id));
      const word=a.blocked?"Blocked":"No blocks confirmed";
      return `<li class="cm-combat-row is-public" data-combat-attacker="${a.attacker}" data-combat-defender="${a.defender}" data-combat-target="${a.planeswalker ?? `seat:${a.defender}`}"><div class="cm-combat-tile" data-attacker="${a.attacker}"><button type="button" class="cm-combat-open" data-action="board-combat-inspect" data-attacker="${a.attacker}" data-card="${a.attacker}" data-combat-light="${a.attacker}" aria-label="${e(`${combatName(combatCard(a.attacker))}: ${word}`)}"></button>
        <strong class="cm-combat-state">${e(word)}</strong><span class="cm-combat-pair">${inspectCombatThumb(a.attacker,'Attacker')}<span class="cm-combat-relation"><span>Attacking</span><span aria-hidden="true">→</span>${a.planeswalker!==undefined ? inspectCombatThumb(a.planeswalker,'Attacked permanent',{label:true}) : `<span>${e(nameOf(a.defender))}</span>`}</span>
        <span class="cm-combat-blocks">${selected.length?selected.map(id=>inspectCombatThumb(id,'Blocker')).join(''):`<span class="cm-combat-empty" aria-label="${a.blocked?'Blocked, no blockers remain':'No blocks confirmed'}" title="${a.blocked?'Blocked · no blockers remain':'No blocks confirmed'}">${a.blocked?'Blocked · no blockers remain':'—'}</span>`}</span></span></div></li>`;
    }).join('');
    const key=`${view.matchId}:${view.state.turnId || view.state.turn}:${attacks.map(a=>a.attacker).join(',')}`;
    return `<section class="cm-combat cm-r4-combat" aria-label="Combat assignments" data-wf="W05"><header><strong>Combat · blocks</strong><span role="status">${e(status)}</span></header><div class="cm-combat-body"><button type="button" class="cm-combat-scroll" data-action="board-combat-scroll" data-by="-1" aria-label="Previous attackers" hidden>‹</button><ul class="cm-combat-groups" data-combat-key="${e(key)}" tabindex="0" aria-label="Attackers; use left and right arrows to scroll" data-wf="W06">${tiles}</ul><button type="button" class="cm-combat-scroll" data-action="board-combat-scroll" data-by="1" aria-label="More attackers">›</button></div></section>`;
  }
  /* THE ONE ANSWER (ROB-544): Send what you assigned. With nothing assigned it reads ⊘ No blocks and sends the empty answer in
     one press (ROB-333's one press, kept); there is no shortcut that clears an assigned block. Its accessible name says the
     whole answer: how many blocks and how many attackers go unblocked. */
  function sendBlocksButton() {
    const own=ownBlockAttacks(),open=own.filter(a=>!draftFor(a.attacker).length).length,n=picked.length,check=blockCheckState();
    const label=n?`⛨ Send ${n}`:'⊘ No blocks';
    const said=`${n?`Send ${n} block${n===1?'':'s'}`:'No blocks'}; ${open} attacker${open===1?'':'s'} not blocked`;
    return b(label,'board-send-blockers',{revision:String(view.revision),choice:view.decision.id,match:view.matchId},true,{disabled:!canSendBlocks()})
      .replace('<button ',`<button aria-label="${e(said)}" title="${e(canSendBlocks()?said:sending?'Sending':socket?.readyState!==1?'Reconnecting to the game':check.why)}" `);
  }
  const offerData = o => ({index:String(o.index),act:o.act || '',card:String(o.cardId),revision:String(view.revision),choice:view.decision?.id || '',match:view.matchId});
  let offeredPending = null;
  const offerAttrs = o => Object.entries(offerData(o)).map(([key,value])=>`data-${key}="${e(value)}"`).join(' ');
  function currentOffer(data) {
    const d=view?.decision;
    if(!data || !d || sending || view.status==="finished" || socket?.readyState!==1 || (offeredPending && offeredPending.match===view.matchId && offeredPending.revision===view.revision) || data.match!==view.matchId || data.choice!==d.id || Number(data.revision)!==view.revision)return null;
    return d.options.find(o=>o.index===Number(data.index) && o.cardId===Number(data.card) && (o.act || '')===data.act) || null;
  }
  function bindOffer(data) {const o=currentOffer(data);if(!o)return false;offeredPending={match:view.matchId,revision:view.revision};send({indices:[o.index]});return true;}
  const undoOffer = id => view?.status==="finished" ? null : view?.decision?.options.find(o=>o.cardId===id && o.act==='undo-play') || view?.decision?.options.find(o=>o.cardId===id && o.act==='undo-land');
  const undoButton = o => `<button type="button" class="cm-undo-drawer" data-action="board-offered-undo" ${offerAttrs(o)}${sending?' disabled':''} aria-label="Undo this play">↶ Undo</button>`;
  /* THE QUICK ACTION TAB (Rob, 2026-10-28: "the little dropdown under each card as a quick action tab for casting, tapping, and undoing"): under a card of yours on the
     mat, on hover or focus, one small drawer: Tap, Cast, Play and Undo, each once. A kind the card offers one way is one press (the card menu's own row, which asks for
     a target in Actions where it needs one); a kind it offers several ways opens the card menu to choose. The same drawer in Focus and 3D. */
  const QUICK = {"activate-mana": "Tap", cast: "Cast", "play-land": "Play"};
  function quickTab(c) {
    const by = new Map();
    for (const o of optionsFor(c.cardId)) if (QUICK[o.act] && o.cardId === c.cardId) by.set(o.act, [...(by.get(o.act) || []), o]);
    return [...by].map(([act, list]) => list.length === 1
      ? `<button type="button" class="cm-quick-do" data-action="board-card-menu-do" ${offerAttrs(list[0])}${sending ? " disabled" : ""} aria-label="${e(sayFor(list[0]))}" title="${e(sayFor(list[0]))}">${QUICK[act]}</button>`
      : `<button type="button" class="cm-quick-do" data-action="board-card-menu-open" data-card="${c.cardId}"${sending ? " disabled" : ""} aria-label="${e(`${QUICK[act]} ${c.name}: ${list.length} ways`)}" title="${e(`${QUICK[act]}: ${list.length} ways`)}">${QUICK[act]} ▾</button>`).join("");
  }
  function cardUndo(c,html,where) {
    const mat=where==='mat', undo=mat?undoOffer(c.cardId):null, quick=mat&&c.name&&!foreignControl(c)?quickTab(c):"";
    if(!quick)return undo?`<span class="cm-card-slot${c.tapped?' is-tapped':''}" data-card-slot="${c.cardId}" data-wf="W14-undo">${html}${undoButton(undo)}</span>`:html;
    const back=undo?`<button type="button" class="cm-quick-do cm-quick-undo" data-action="board-offered-undo" ${offerAttrs(undo)}${sending?' disabled':''} aria-label="Undo this play">↶ Undo</button>`:"";
    return `<span class="cm-card-slot${c.tapped?' is-tapped':''}" data-card-slot="${c.cardId}" data-wf="W14-undo">${html}<span class="cm-undo-drawer cm-quick-drawer" role="group" aria-label="${e(c.name)}: quick actions">${quick}${back}</span></span>`;
  }
  /* TARGETED (Rob, 2026-10-26: "I should be able to see which card was targeted of mine (a red highlight outline around the
     card could work)"): a card of yours that another player's spell or ability on the stack targets is outlined in red
     while it waits there and as it resolves -- when you are asked what to do about it too -- and says by what. */
  const targetedBy = (c) => (c.controller === view.seat && view.state.stack?.length
    ? view.state.stack.filter((s) => s.playerId !== view.seat && (s.targets || []).some((t) => t.kind === "object" && t.id === c.cardId)).map((s) => (s.faceDown || !s.name ? "a face-down spell" : s.name))
    : []);
  /* THE COUNT A CARD TURNS ON (ROB-690; Rob, 2026-12-24: "a counter on things that require devotion and similar. For example, Purphoros,
     God of the Forge. And we should have a small print saying whether it's a creature or not"). Both come from the room (`depends`,
     `sometimesCreature`; game/engine/projection.mjs): how many it counts now of how many it needs, with the mana symbols devotion counts,
     and, on a card that is a creature only part of the time, which it is now. */
  const gauges = (c) => c.depends || [];
  const gaugeWords = (g) => `${g.devotion ? `devotion to ${g.devotion.map((x) => COLOR_NAMES[x] || x).join(" and ")} ` : ""}${g.count} of ${g.needs}`;
  /* THE KEYWORDS A CREATURE HAS NOW (B11: nothing showed what Odric had given the team): the view's `keywords` are its
     current ones, granted as much as printed. Shorthand on the tile and in combat, the words in the accessible name. */
  const KW_SHORT = {"Flying": "Fly", "Reach": "Reach", "First Strike": "1st", "Double Strike": "2×", "Deathtouch": "DT", "Trample": "Tramp",
    "Lifelink": "Link", "Vigilance": "Vig", "Haste": "Haste", "Menace": "Menace", "Indestructible": "Indes", "Hexproof": "Hex", "Shroud": "Shroud",
    "Defender": "Def", "Ward": "Ward", "Protection": "Pro", "Infect": "Inf", "Shadow": "Shadow", "Fear": "Fear", "Intimidate": "Intim", "Skulk": "Skulk"};
  const kwNow = c => c?.types?.includes("Creature") && !c.faceDown ? [...new Set(c.keywords || [])].filter(k => KW_SHORT[k]) : [];
  const kwChips = c => kwNow(c).length ? `<small class="cm-kw" title="${e(kwNow(c).join(", "))}"><span aria-hidden="true">${kwNow(c).map(k => KW_SHORT[k]).join(" ")}</span><span class="cm-sr-only"> ${e(kwNow(c).join(", "))}</span></small>` : "";
  /* What it assigns, where that is not its power (CR 510.1a; B10: a 0/6 that hit for six). */
  const assignsMark = c => c?.assigns === undefined ? "" : `<i class="cm-assigns"><span aria-hidden="true">⚔${e(c.assigns)}</span><span class="cm-sr-only"> assigns ${e(c.assigns)} combat damage</span></i>`;
  const ptSaid = c => `${c.power}/${c.toughness}${c.assigns === undefined ? "" : `, assigns ${c.assigns} combat damage`}`;
  function card(c, {where = "mat", action = "board-card", arrange = false, host = null} = {}) {
    const opts = optionsFor(c.cardId), mine = view.decision && !sending, aimed = targetedBy(c);
    const bright = mine && opts.length > 0, chosen = opts.some((o) => picked.includes(o.index));
    const creature = c.name && c.types.includes("Creature") && c.power !== null, upright = UPRIGHT.has(where), fight = combatOf(c);
    const controlled = (where === "mat" || where === "attached") && foreignControl(c);
    const worn = where === "mat" || where === "land-stack" ? riders(c) : [];
    const cls = ["cm-bcard", controlled ? "is-controlled" : "", c.name ? "" : "is-back", Number.isFinite(c.commanderTax) ? "has-tax" : "", c.tapped && !upright ? "is-tapped" : "", bright ? "is-bright" : "", chosen ? "is-picked" : "", coachShown.has(c.cardId) ? "is-coach-shown" : "", (where === "hand" || where === "fan") && mine && !bright ? "is-dim" : "", selected === c.cardId && where !== "pick" ? "is-selected" : "", aimed.length ? "is-targeted" : ""].filter(Boolean).join(" ");
    const look = c.name && c.appearance && c.appearance.token ? c.appearance.token : "";
    const marks = [look ? `<span class="cm-bcard-mark is-look" data-look="${e(look)}">≈ ${e(look)}</span>` : "", c.tapped && upright ? `<span class="cm-bcard-mark is-state">Tapped</span>` : "", ...fight.map((f) => `<span class="cm-bcard-mark is-combat">${f.mark}</span>`), c.damage ? `<span class="cm-bcard-mark">${c.damage} damage</span>` : "", ...Object.entries(c.counters || {}).map(([k, n]) => `<span class="cm-bcard-mark">${n} ${e(k)}</span>`),
      ...gauges(c).map((g) => `<span class="cm-bcard-mark is-gauge${g.count >= g.needs ? " is-met" : ""}">${(g.devotion || []).map((x) => C.mana(`{${x}}`)).join("")}<span><b>${g.count}</b> of ${g.needs}</span></span>`),
      c.sometimesCreature ? `<span class="cm-bcard-mark is-kind">${c.types.includes("Creature") ? "Creature" : "Not a creature"}</span>` : "",
      (where === "mat" || where === "attached") && kwNow(c).length ? `<span class="cm-bcard-mark is-kw" aria-hidden="true">${kwNow(c).map((k) => KW_SHORT[k]).join(" ")}</span>` : ""].join("");
    /* Its name first, then what is shown on it as a person looking at it would say it: tapped, its power and toughness,
       in combat, damage marked, counters, chosen or picked to read; then what it can do now (the accessibility pass). */
    /* THE COMMANDER TAX (ROB-29; CR 903.8): on a commander in the command zone, the generic it costs more for each time it
       was cast from there (the room's `commanderTax`), at its top-right as Rob asked, and said with its name. */
    const tax = Number.isFinite(c.commanderTax) ? c.commanderTax : null;
    const state = [tax !== null ? `commander tax ${tax}` : "", c.tapped ? "tapped" : "", creature ? ptSaid(c) : "", ...(where === "mat" || where === "attached" ? kwNow(c) : []), ...fight.map((f) => f.said), c.damage ? `${c.damage} damage` : "", ...Object.entries(c.counters || {}).map(([k, n]) => `${n} ${k} counter${n === 1 ? "" : "s"}`),
      ...gauges(c).map(gaugeWords), c.sometimesCreature ? (c.types.includes("Creature") ? "a creature now" : "not a creature now") : "",
      host ? `attached to ${controlName(host)}` : "", worn.length ? `attached: ${worn.map(controlName).join(", ")}` : "",
      chosen ? "chosen" : "", selected === c.cardId && where !== "pick" ? "selected" : "", aimed.length ? `targeted by ${aimed.join(" and ")}` : ""].filter(Boolean);
    /* What it can do, each kind once ("Cast Zap, 4 ways"), not the card's name once per target. */
    const can = [...new Set(opts.map((o) => verbFor(o)))];
    /* A FACE-DOWN CARD (CR 708.2a) is the back of a card, and says so: never its name, not even to the player allowed to
       look at it (CR 708.5) -- the board does not show it, so it does not say it. */
    const named = c.name || (c.faceDown ? `Face-down ${(c.types || []).includes("Creature") ? "creature" : "card"}` : "A hidden card");
    /* WHY NOT (ROB-24): a card of the person's own that nothing offered plays says why, from the room (`why`). */
    const label = `${named}${look ? `, ${lookWords(c.appearance)}` : ""}${controlled ? `, ${controlSummary(c)}` : ""}${state.length ? ", " + state.join(", ") : ""}${bright ? `: ${can.join(" or ")}${opts.length > can.length ? `, ${opts.length} ways` : ""}` : c.why ? `. ${c.why}` : ""}`;
    if (!c.name && !c.faceDown) return `<div class="cm-bcard is-back" role="img" aria-label="${e(label)}"></div>`;
    /* AN EMBLEM (CR 114; ROB-192: Elspeth, Sun's Champion's −7 left nothing to see): no card and no picture, so a tile that says
       what it is and what it does, read whole by a screen reader. */
    if (c.emblem) return `<div class="cm-bcard cm-bcard-emblem" role="img" tabindex="0" aria-label="${e(`${c.name}: ${c.text || ""}`)}"><b>Emblem</b><small>${e(c.text || "")}</small></div>`;
    /* NO NATIVE `title` ON A CARD (ROB-202, Luke's playtest): the browser draws it at the pointer, over the card's type line and
       rules text, and the page cannot move it. What it said is kept: "targeted by" is in the label above, and how to reorder is
       the card's aria-description. The hover pops the card up large, away from the pointer. */
    const html = `<button type="button" class="${cls}" data-action="${action}" data-card="${c.cardId}" data-card-revision="${view.revision}" data-card-choice="${e(view.decision?.id || '')}" data-card-match="${e(view.matchId)}"${arrange ? ` data-arrange-card="true" aria-description="Drag to move or reorder it; with a keyboard, M picks it up to move, and Shift + Alt + arrow keys reorder it"` : where === "hand" || where === "fan" ? ` data-hand-card="true" aria-description="Drag to play it or to reorder your hand; Shift + Alt + Left or Right reorders with a keyboard"` : ""} aria-label="${e(label)}">
      ${c.name ? `<span class="cm-bcard-name">${e(c.name)}</span>` : ""}${creature ? `<span class="cm-bcard-pt">${c.power}/${c.toughness}${c.assigns === undefined ? "" : ` <i class="cm-assigns" aria-hidden="true">⚔${c.assigns}</i>`}</span>` : ""}${tax !== null ? `<span class="cm-bcard-tax" title="Commander tax: {${tax}} more to cast it from the command zone">+${tax}</span>` : ""}
      ${c.name ? `<img src="${e(pictureOf(c.name, c))}"${c.appearance ? ` data-look-fallback="${e(pictureOf(c.name))}"` : ""} alt="" draggable="false" loading="lazy" referrerpolicy="no-referrer">` : ""}${controlled ? `<span class="cm-control-label">Owner: ${e(nameOf(c.owner))}</span>` : ""}${marks ? `<span class="cm-bcard-marks">${marks}</span>` : ""}</button>`;
    return cardUndo(c,html,where);
  }

  /* ---- the strip ---- */
  const stepInfo = () => {
    const s = view.state, at = stepAt(s.phase);
    return {at, step: at < 0 ? "Opening hands" : STEPS[at][0], detail: COMBAT_STEP[s.phase] ? ` · ${COMBAT_STEP[s.phase]}` : "",
      next: at < 0 ? "" : at + 1 < STEPS.length ? STEPS[at + 1][0] : "Next turn"};
  };
  /* What the strip says (item 12). Priority on another player's turn says whose step it is and that you may
     respond; on your own turn the button's words carry it (item 10) -- with a spell on the stack, that you may
     respond, the button naming the spell -- and the draw's button is its own words. */
  const waitingText = (ribbon = false) => {
    const d = view.decision, s = view.state;
    if (view.status === "finished") return "The game is over.";
    if (d && sending) return "Sent…";
    if (d && d.kind === "priority") {
      const at = stepAt(s.phase);
      if (!isYou(s.turnPlayerId) && at >= 0) return `${nameOf(s.turnPlayerId)}'s ${THEIR_STEP[STEPS[at][0]]} · you may respond`;
      return s.stack.length ? "You may respond" : "";
    }
    if (d) return d.kind === "draw" || ribbon ? "" : d.title;
    /* The room plays the AI seats in slices (game/room/room.mjs, `continuing`): nobody is asked until they stop. */
    if (view.continuing) return "The AI players are taking their turns…";
    return view.waitingOn ? `Waiting on ${view.waitingOn === view.seatId ? "you" : seatName(view.waitingOn)}` : "";
  };
  const canPass = () => {const d = view.decision; return !!d && d.kind === "priority" && !sending && view.status !== "finished";};
  /* ONE BUTTON THAT SAYS WHAT PASSING WILL DO (item 10): the same pass to the room, in the words for now -- Next
     step on your turn with the stack empty, Resolve and the spell's name with something on it, Pass on another
     player's turn. In the draw step of your turn it is Draw card, and the click draws (item 13; the Oct 15 playtest's
     confirmed decisions name it Draw card). */
  /* In your own end step it is End turn (Rob, 2026-10-11: "passing the turn to the next player should always require
     player confirmation"): the room always asks you there (game/room/room.mjs, `endsTurn`). */
  function passLabel() {
    /* Once the game is over there is nothing to pass or resolve: the button, disabled, says so (it said "Resolve" and the
       name of a spell left on the stack). */
    if (view.status === "finished") return "Game over";
    const s = view.state, top = s.stack.length ? s.stack[s.stack.length - 1] : null;
    if (top) return top.name ? `Resolve ${top.name}` : "Let it resolve";
    const d = view.decision, pass = d && d.kind === "priority" ? d.options.find((o) => o.act === "pass") : null;
    if (pass && pass.endsTurn) return "End turn";
    return isYou(s.turnPlayerId) ? "Next step" : "Pass";
  }
  function passButton(cls = "compact") {
    const d = view.decision;
    if (!d || view.status === "finished" || !["draw","priority"].includes(d.kind)) return "";
    if (d && d.kind === "draw" && view.status !== "finished") return b("Draw card", "board-draw", {}, true, {cls, disabled: sending});
    return b(passLabel(), "board-pass", {}, !picked.length && actionCard === null, {cls, disabled: !canPass()});
  }
  /* GO BACK A STEP (Rob, 2026-12-16: "make it possible for a player to go back a step when in their turn, when they have not
     taken the first action in the next step"). The room offers it on your own decision while nothing has happened since your
     Next step (game/room/room.mjs, `decision.stepBack`: the step, by name); a press sends {type: "step-back"} and the game
     goes back to that step, you holding priority there. Beside the pass, and in a question's pop-up (Declare attackers, the
     draw), where your first action in the new step would be. */
  function stepBackButton(cls = "compact") {
    const d = view.decision, to = d?.stepBack?.to;
    if (!to || view.status === "finished" || view.spectator === true) return "";
    return b(`Back to ${to}`, "board-step-back", {choice: d.id}, false, {cls, disabled: sending})
      .replace("<button ", `<button aria-label="Go back to ${e(to)}" title="Go back to ${e(to)}: nothing has happened since you moved on" `)
      .replace(`>${e(`Back to ${to}`)}</button>`, `>${CHEV_LEFT}<span>${e(`Back to ${to}`)}</span></button>`);
  }
  /* RESOLVE ALL, beside the pass (Rob, 2026-10-09): a run of identical triggers on top of the stack -- a thousand
     Intruder Alarm triggers -- let resolve with one click rather than one each. The room offers it (game/room/room.mjs,
     `triggerRun`) and passes for you through that run only; anything else on top, and you are asked again. */
  const resolveAllOption = () => {const d = view.decision; return d && d.kind === "priority" ? d.options.find((o) => o.act === "resolve-all") || null : null;};
  function resolveAllButton(cls = "compact") {
    const o = resolveAllOption();
    if (!o || view.status === "finished") return "";
    return b(`Resolve all ${Number(o.count).toLocaleString("en-US")}`, "board-resolve-all", {}, false, {cls, disabled: sending});
  }
  /* THE TURN'S SEVEN STEPS, ALWAYS IN VIEW (Rob, 2026-10-12: "I want to see all 7 phases listed out during each turn,
     which phases are complete and which is active and which are yet to come, but very concise yet readable"). One
     ribbon in the strip on every turn, whoever's it is: the steps gone by struck through and dimmed, the step now a
     chip in the accent with its combat sub-step, the steps to come in ink. The ribbon is a button: it opens the same
     steps menu the old "n / 7 ▾" did. Narrow windows show each step's short form (`data-short`), the current one whole.
     The current step keeps the class .cm-board-step, which the suites and docs/playtest-harness.md read for its words. */
  const SHORT = ["Un", "Up", "Dr", "M1", "Cb", "M2", "End"];
  function turnRibbon() {
    const {at, step, detail} = stepInfo();
    if (at < 0) return `<span class="cm-board-step is-alone">${e(step)}</span>`;
    const items = STEPS.map(([label], i) => i === at
      ? `<li class="is-now cm-board-step" title="${e(step+detail)}"><span class="cm-step-long">${e(step)}${e(detail)}</span><span class="cm-step-short" aria-hidden="true">${SHORT[i]}</span></li>`
      : `<li class="${i < at ? "is-done" : "is-next"}"><span class="cm-step-long">${e(label)}</span><span class="cm-step-short" aria-hidden="true">${SHORT[i]}</span></li>`).join("");
    return `<button type="button" class="cm-board-count cm-board-ribbon-button" data-action="board-steps" aria-expanded="${stepsOpen}" aria-label="Step ${at + 1} of ${STEPS.length}, ${step}${detail}; show the steps"><ol class="cm-board-ribbon is-strip" aria-hidden="true">${items}</ol></button>`;
  }
  function switcher(icons = false) {
    return `<span class="cm-board-views" role="group" aria-label="View">${VIEWS.map(([k, icon, label]) => `<button type="button" class="v-button compact${mode === k ? " is-on" : ""}" data-action="board-view" data-view="${k}" aria-pressed="${mode === k}"${icons ? ` aria-label="${label}" title="${label}"` : ` title="${label}"`}>${icons ? icon : `${icon}<span class="cm-view-word"> ${label}</span>`}</button>`).join("")}</span>`;
  }
  /* THE APP'S PAGES ARE IN YOUR ACCOUNT MENU, AT THE TABLE ONLY (ROB-724, D5): the board covers the rail, so the menu gets four
     links while it is open from the board's avatar, and loses them as it shuts. They were a flyout off Table ▾. */
  const PAGES = [["Decks", "#decks"], ["Library", "#cards"], ["Explore", "#discover"], ["Play lobby", "#game"]];
  const accountMenu = document.getElementById("cm-user-menu");
  accountMenu?.addEventListener("beforetoggle", (event) => {
    accountMenu.querySelector(".cm-menu-pages")?.remove();
    if (event.newState !== "open" || !C.accountMenuChip?.()?.closest?.("#cm-board")) return;
    const pages = document.createElement("nav");
    pages.className = "cm-menu-group cm-menu-pages"; pages.setAttribute("aria-label", "CrankMagic pages");
    pages.innerHTML = `<p aria-hidden="true">CrankMagic pages</p><div>${PAGES.map(([l, h]) => `<a href="${h}">${l}</a>`).join("")}</div>`;
    accountMenu.querySelector("#cm-account-out").before(pages);
  });
  accountMenu?.addEventListener("click", (event) => {if (event.target.closest(".cm-menu-pages a")) C.closeAccountMenu({restoreFocus: false});});
  function stepsMenu() {
    const at = stepAt(view.state.phase);
    return `<div class="cm-board-menu cm-board-steps" role="group" aria-label="This turn's steps" id="cm-board-steps"><h3>This turn</h3>${ribbon(true, at)}<p class="cm-muted">Done steps are struck through; the current one is in brass.</p></div>`;
  }
  /* THE TABLE'S SIDE OF SETTINGS (ROB-724). Every Play setting is one row in crankmagic-settings-play.js, and the app and the
     table draw the same rows in the same window. What a row cannot know by itself -- the mat on your seat, the land behind
     the boards, what the room is told, the sound now playing -- it asks here. The four-tab Play settings window is gone. */
  const redraw = () => {if (view && attached) draw();};
  const seatOf = () => (view && attached && view.spectator !== true && Number.isInteger(view.seat) ? table?.seats?.[view.seat] || null : null);
  C.playTable = {
    live: () => !!(view && attached),
    redraw,
    told() {prefer(); redraw();},
    /* Your seat's mat: seen at once, kept for this table and your next ones by Save. Null where you have no seat. */
    mat: () => {const seat = seatOf(); return seat ? seat.mat || "felt" : null;},
    showMat(mat) {matPreview = mat; redraw();},
    async keepMat(mat) {
      const T = C.tableTools, seat = seatOf(), was = seat?.mat;
      if (!seat || !table?.tableId) {T.rememberMat(mat); return;}
      seat.mat = mat; matPreview = null; redraw();
      try {await T.api("POST", `${T.tableUrl(table.tableId)}/mat`, {mat}); T.rememberMat(mat);}
      catch (error) {seat.mat = was; redraw(); C.notice(`Your mat did not change: ${error.message}`, true, {undo: false});}
    },
    background: () => globalThis.CrankStage?.backgroundOf(appearance.background).id,
    showBackground(id) {backgroundPreview = id; redraw();},
    keepBackground(id) {appearance.background = id; backgroundPreview = null; keep("cm-stage-background", id); redraw();},
    sound: () => sound(),
    keepMuted(on) {const a = sound(); if (!a) return; a.setMuted(on); if (!on && view && attached) {const bed = CrankAudio.bedFor(view, view.seat); if (bed) a.startBgm(bed);}},
    modules: PANE_MODULES,
    layout: () => paneLayout(),
    /* A drawer layout just saved: the arrows that order the modules are out, and what is asked of you stays in reach. */
    layoutKept() {paneEditing = true; if (view?.decision) openModuleDrawer("actions"); if (coach.open) openModuleDrawer("coach"); redraw();},
  };
  /* ---- THE PLAYMAT, one component at three sizes ----
     focus  the Focus view's board: zone frames, labels, the History band, the step ribbon on your own board
     full   Full screen's big board, and `opp` its opponents: full bleed, no frames, zones implied by placement
     phone  the phone's one board */
  /* Your mat, and the land behind the boards, while Settings has one chosen and not yet saved: seen at once, put back by Cancel. */
  let matPreview = null;
  const matOf = (i) => (matPreview !== null && view && isYou(i)) ? matPreview : ((table && table.seats && table.seats[i]) || {}).mat || "felt";
  const seatLabel = (p) => (isYou(p.playerId) ? `You · ${p.name}` : p.name);
  function seatFlag(p) {
    const i = p.playerId, gone = departed(i), dropped = away.get(i);
    return gone ? (gone === "timed-out" ? "Timed out · not finished" : "Conceded")
      : p.health.status === "lost" ? "Out of the game"
      : dropped ? `Dropped · back by ${new Date(dropped).toLocaleTimeString("en-US", {hour: "numeric", minute: "2-digit"})}`
      : view.waitingOn === `s${i}` ? "Deciding" : view.state.turnPlayerId === i ? "● Active" : "";
  }
  /* WHOSE TURN IT IS, marked on that seat's card in the side pane -- Focus's tiles, Full screen's vitals -- as well as
     the strip's Turn (Rob, 2026-10-09: "Needs more clear indication of who's turn it is on. Icon on the Card in the
     left or right side pane"). */
  const TURN_ICON = `<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 4.5v7l5.5-3.5z" fill="currentColor"/></svg>`;
  const turnMark = (i) => view.state.turnPlayerId !== i ? "" : `<span class="cm-board-turn-mark" role="img" aria-label="${isYou(i) ? "Your turn" : `${e(nameOf(i))}'s turn`}" title="${isYou(i) ? "Your turn" : `${e(nameOf(i))}'s turn`}">${TURN_ICON}<b>${isYou(i) ? "Your turn" : "Turn"}</b></span>`;
  /* THE MONARCH (ROB-289; Rob, 2026-11-24: "We also need to add an indicator for who is the monarch when the monarch tag is in
     play"; CR 725). The view's `monarch: true` is on the monarch alone (game/engine/projection.mjs). A crown before the seat's
     name wherever the board names a seat, so a long name's ellipsis never cuts it; with no monarch, nothing at all is drawn. Its
     one line on hover, and a press calls it out (MONARCH_LINE). */
  const MONARCH_LINE = "Draws a card at their end step; combat damage to them takes the crown";
  const isMonarch = (p) => !!p && p.monarch === true;
  const monarchMark = (p) => isMonarch(p) ? `<span class="cm-monarch" role="img" aria-label="the monarch" title="The monarch: ${MONARCH_LINE}">♛</span>` : "";
  function ribbon(active, at = stepAt(view.state.phase)) {
    return `<ol class="cm-board-ribbon" aria-label="Steps">${STEPS.map(([label], i) => `<li class="${!active ? "" : i < at ? "is-done" : i === at ? "is-now" : ""}">${e(label)}</li>`).join("")}</ol>`;
  }
  /* The two bars' sliders: one scope each, continuous, the value beside it (AGENTS.md: sizes are sliders). */
  const grip = (kind, label, now, [lo, hi], orient = "horizontal", extra = "") => `<span class="cm-board-grip${orient === "vertical" ? " is-upright" : ""}" role="separator" aria-orientation="${orient}" tabindex="0" data-drag="${kind}"${extra} aria-label="${e(label)}" aria-valuemin="${lo}" aria-valuemax="${hi}" aria-valuenow="${now}" title="${e(label)}"></span>`;
  /* A card-shaped zone: the top card (or the back of the library, its count on it), the name and the count below. */
  function pile(label, zone, top, {back = false, draw: drawing = false, list = null} = {}) {
    /* Your library, while your draw waits for you (a game launched with the held draw): clicking it draws, as Draw a card
       does (Rob, 2026-10-09: "Clicking the library pile should Draw a Card also on a Draw turn"). */
    /* PARTNERS (ROB-29, Oct 20): the command zone draws every card in it, the second overlapping the first like a small
       pile, so Kraum is there to see, inspect and cast beside Tymna rather than only under "You can also". */
    const many = label === "Command" && zone.cards.length > 1;
    /* A library's top card face up when the view shows it (ROB-227: Conspicuous Snoop's "play with the top card of your library
       revealed", a look at the top): the card itself, with its offers. While the draw waits, the pile is still the draw, the
       revealed card on its face. */
    const face = many ? `<span class="cm-board-partners">${zone.cards.map((c) => card(c)).join("")}</span>` : drawing
      ? `<button type="button" class="cm-bcard ${top?.name ? "is-bright" : "is-back is-bright"}" data-action="board-draw" aria-label="Draw card: your library, ${zone.count}${top?.name ? `, ${e(top.name)} on top` : ""}"${sending ? " disabled" : ""}>${top?.name ? `<img src="${e(pictureOf(top.name, top))}" alt="" referrerpolicy="no-referrer">` : ""}<b class="cm-bcard-count">${zone.count}</b></button>`
      : top ? card(top)
      : `<div class="cm-bcard is-empty${back && zone.count ? " is-back" : ""}" aria-hidden="true">${back && zone.count ? `<b class="cm-bcard-count">${zone.count}</b>` : ""}</div>`;
    return `<figure class="cm-mat-zone cm-board-pile" data-zone="${e(label.toLowerCase())}" aria-label="${e(label)}, ${zone.count}" title="${e(label)}, ${zone.count}">${face}${list !== null && zone.count ? pileListButton(list, label, zone.count) : ""}<figcaption><b>${zone.count}</b></figcaption></figure>`;   /* the count alone: a pile's name never changes with the game, so it is said (the label, the tooltip), not shown (ROB-674) */
  }
  const cardOrders=new Map(), zonePositions=new Map();
  const zoneKey=seat=>`cm-board-zone-split:${mode}:${seat}`;
  function zoneShare(seat) {const value=Number(stored(zoneKey(seat)));return value>=.2&&value<=ZONE_MOST?value:.6;}
  /* THE LANDS CAN BE PULLED DOWN TO ONE ROW OF SMALL CARDS (Rob, 2026-12-28: "I should be able to pull the land section much further down, creating a much
     larger battlefield section"). The divider stopped where the lands had one row at the battlefield's card size. Past that, by the player's own drag alone,
     the lands' cards are drawn smaller to keep their row whole: down to LAND_LEAST of the battlefield's, never under LAND_CARD px. The mat's foot, and so
     the room under it, stays where it is. */
  const ZONE_MOST=.92, LAND_LEAST=.42, LAND_CARD=44;
  const zoneKept=seat=>stored(zoneKey(seat))!==null;
  /* A number's width on a card, always as a board zoomed twice draws it (ROB-782), as sharp as most are. A 3D board's content is zoomed to stay sharp (--mat-zoom), by the size it is drawn at,
     and a computer that draws letters on whole px gives the same number another width at another zoom: the smallest card, and the table with it, then had two sizes for
     one board. Kept by all that decides it, so a board is laid out again only for a number not seen before. */
  const badgeWidths=new Map();
  function badgeWidth(mat,badge,css,fonts) {
    const key=[badge.className,badge.textContent,css.font,css.letterSpacing,css.paddingLeft,css.paddingRight,css.minWidth,fonts].join('|');
    if(!badgeWidths.has(key)){
      const zoomed=mat.closest('.cm-stage-front>*,.cm-stage-rear>*,.cm-stage-slot>*')||mat;   /* what the stage zooms: your mat, or what holds an opponent's */
      const own=zoomed.style.getPropertyValue('--mat-zoom');zoomed.style.setProperty('--mat-zoom','2');
      const px=name=>parseFloat(css[name])||0;
      const width=px('width')+(css.boxSizing==='border-box'?0:px('paddingLeft')+px('paddingRight')+px('borderLeftWidth')+px('borderRightWidth'));
      if(own)zoomed.style.setProperty('--mat-zoom',own);else zoomed.style.removeProperty('--mat-zoom');
      if(badgeWidths.size>2000)badgeWidths.clear();
      badgeWidths.set(key,Math.round(width));
    }
    return badgeWidths.get(key);
  }
  function fitCardCaptions(host,fonts='') {
    for(const mat of host.querySelectorAll('.cm-mat[data-fit]')){
      let minimum=0;
      for(const badge of mat.querySelectorAll('.cm-bcard-pt,.cm-bcard-count,.cm-bcard-tax')){
        if(!badge.getClientRects().length)continue;
        const css=getComputedStyle(badge);if(css.visibility==='hidden')continue;
        minimum=Math.max(minimum,badgeWidth(mat,badge,css,fonts)/(badge.matches('.cm-bcard-count')?1:.95)+4);
      }
      mat.style.setProperty('--caption-card-min',`${Math.ceil(minimum)}px`);
    }
  }
  function fitPileCaptions(host) {
    for(const pile of host.querySelectorAll('.cm-board-pile')){
      pile.removeAttribute('data-caption-none');
      const caption=pile.querySelector('figcaption'),count=caption?.querySelector('b');if(!count)continue;
      const css=getComputedStyle(caption),available=Math.min(caption.clientWidth,pile.clientWidth)-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight);
      pile.setAttribute('data-caption-compact','');   /* a caption is its count, centered (ROB-674: the pile's name is said, not shown) */
      /* Not even its count fits the frame (the text size past what a card this small holds): the count is left unseen, the pile's label still says it. */
      pile.toggleAttribute('data-caption-none',pile.hasAttribute('data-caption-compact') && count.offsetWidth>available);
    }
  }
  /* What a row of battlefield cards, turned 30 degrees, stands tall per card width: 1.27 cut under the type line, 1.72 whole
     (ROB-674; the one number is --card-keep, crankmagic-stage.css). */
  const cardRow=el=>.5+.866*1.4*(parseFloat(getComputedStyle(el).getPropertyValue('--card-keep'))||1);
  function zoneMetrics(mat) {
    const grid=mat.querySelector('.cm-mat-grid'),field=grid.querySelector('.cm-board-field'),lands=grid.querySelector('.cm-board-lands');
    const number=(el,key)=>parseFloat(getComputedStyle(el)[key])||0;
    const outer=el=>el?el.offsetHeight+number(el,'marginTop')+number(el,'marginBottom'):0;
    const padding=el=>number(el,'paddingTop')+number(el,'paddingBottom')+number(el,'borderTopWidth')+number(el,'borderBottomWidth');
    const bc=mat.querySelector('.cm-bcard')?.offsetWidth || 60,row=Math.ceil(bc*cardRow(mat)+4);
    /* A row of turned cards and the zone's own padding. The zone's name and its rows' headings are said, not shown (ROB-674):
       they take no room. */
    const fieldMin=row+8, landMin=row+8;
    const chip=grid.querySelector(':scope>.cm-board-chip'),history=grid.querySelector(':scope>.cm-board-band'),gap=number(grid,'rowGap');
    const historyMin=history&&!mat.closest('.cm-stage-slot')?number(history,'minHeight'):0,rows=history||mat.dataset.fit==='phone'?5:4;
    const extra=padding(grid)+8+outer(chip)+historyMin+gap*(rows-1);
    const head=mat.querySelector('.cm-mat-head');
    // A constrained grid can squeeze the header to its padding before its first fit. Its actual
    // seat facts still need their intrinsic height; a later Hand-size fit must not discover it anew.
    const header=head?Math.max(outer(head),Math.max(0,...[...head.children].map(outer))+padding(head)+number(head,'marginTop')+number(head,'marginBottom')):0;
    const least=mat.dataset.fit==='phone'?bc:Math.min(bc,Math.max(LAND_CARD,bc*LAND_LEAST,number(mat,'--caption-card-min')));
    const landLow=Math.min(landMin,Math.ceil(least*cardRow(mat)+4)+8);
    return {fieldMin,landMin,landLow,extra,header};
  }
  /* The lands' cards at the size that keeps one row of them whole in `room`, where that is under a row of the battlefield's. */
  function fitLandCards(grid,room) {
    const lands=grid.querySelector('.cm-board-lands');if(!lands)return;
    if(room>=Number(grid.dataset.landRow)-.5){lands.style.removeProperty('--bc');return;}
    lands.style.setProperty('--bc',`${Math.floor((room-12)/cardRow(lands)*10)/10}px`);
  }
  function fitBoardZones(host) {
    for(const grid of host.querySelectorAll('.cm-mat-grid')) {
      grid.querySelector('.cm-board-lands')?.style.removeProperty('--bc');   /* measured at the battlefield's card size */
      const mat=grid.closest('.cm-mat'),{fieldMin,landMin,landLow,extra,header}=zoneMetrics(mat),low=zoneKept(Number(mat.dataset.seat))?landLow:landMin;
      const total=Math.max((fieldMin+landMin)*(mat.closest('.cm-stage-slot')?1:1.2),mat.dataset.fit==='phone'?innerHeight*.65:mat.clientHeight-header-extra),share=zoneShare(Number(mat.dataset.seat));
      const field=Math.max(fieldMin,Math.min(total-low,total*share));
      grid.style.setProperty('--field-px',`${field}px`);grid.style.setProperty('--lands-px',`${total-field}px`);
      grid.dataset.zoneTotal=String(total);grid.dataset.fieldMin=String(fieldMin);grid.dataset.landMin=String(landLow);grid.dataset.landRow=String(landMin);fitLandCards(grid,total-field);
      grid.querySelector('[data-drag="zones"]')?.setAttribute('aria-valuenow',String(Math.round(field/total*100)));
    }
  }
  /* A point of the screen in the mat's own pixels, whatever the table's tilt: read off three marks at (0,0), (100,0) and (0,100). */
  function matPoint(grid,x,y) {
    const point=el=>{const r=el.getBoundingClientRect();return hud()?CrankStage.pick(r.x,r.y):{x:r.x,y:r.y};};
    const [o,a,b]=['o','x','y'].map(id=>point(grid.querySelector(`[data-zone-probe="${id}"]`))),p=hud()?CrankStage.pick(x,y):{x,y};
    if(!o||!a||!b||!p)return null;
    const ax=a.x-o.x,ay=a.y-o.y,bx=b.x-o.x,by=b.y-o.y,det=ax*by-ay*bx;
    return Math.abs(det)>.0001?{x:((p.x-o.x)*by-(p.y-o.y)*bx)/det*100,y:((p.y-o.y)*ax-(p.x-o.x)*ay)/det*100}:null;
  }
  const zonePoint=(grid,x,y)=>matPoint(grid,x,y)?.y ?? null;
  function setZones(seat,field,total,{save=true}={}) {
    const grid=document.querySelector(`#cm-board .cm-mat[data-seat="${seat}"] .cm-mat-grid`);if(!grid)return;
    const bounded=Math.max(Number(grid.dataset.fieldMin),Math.min(total-Number(grid.dataset.landMin),field));
    grid.style.setProperty('--field-px',`${bounded}px`);grid.style.setProperty('--lands-px',`${total-bounded}px`);fitLandCards(grid,total-bounded);
    grid.querySelector('[data-drag="zones"]')?.setAttribute('aria-valuenow',String(Math.round(bounded/total*100)));
    if(save)keep(zoneKey(seat),bounded/total);fitCardRows(document.getElementById('cm-board'));
  }
  const cardOrderKey=section=>`cm-card-order:${C.signedInAs?.() || 'local'}:${view?.matchId || tableId}:${view?.seat}:${section}`;
  /* WHICH BATTLEFIELD ROW A CARD STANDS IN (Rob, 2026-10-27: "We don't lock in creatures, etc. to first row and artifacts, etc. to second row. We default play them there, but players can drag them to where they want them"). The rows are where a card goes by default; a card dragged to the other row is remembered here, for this game on this device. */
  const rowKey=()=>`cm-card-rows:${C.signedInAs?.() || 'local'}:${view?.matchId || tableId}:${view?.seat}`;
  const cardRows=new Map();
  function rowMoves() {
    const key=rowKey();let moves=cardRows.get(key);
    if(!moves){try{const parsed=JSON.parse(stored(key) || '{}');moves=parsed && typeof parsed==='object' && !Array.isArray(parsed)?parsed:{};}catch{moves={};}cardRows.set(key,moves);}
    return moves;
  }
  /* WHERE A CARD OF YOURS STANDS (ROB-689; Rob, 2026-12-24: "the location of a card on the battlefield"). A card let go over bare
     battlefield stays there: [id, x, y], the card's middle as a share of the battlefield, so it holds at every card size and in
     every view. Kept for this game on this device, as the rows are; the last one moved lies on top. A phone's battlefield is a
     scrolling column with no room to place cards in, so it draws them in their rows. */
  let carry=null;   /* the placed card the keyboard is moving */
  const cardSpots=new Map(), spotKey=()=>rowKey().replace('cm-card-rows','cm-card-spots'), canPlace=()=>!phone();
  function spots() {
    const key=spotKey();let list=cardSpots.get(key);
    if(!list){
      try{const parsed=JSON.parse(stored(key) || '[]');list=Array.isArray(parsed)?parsed.filter(p=>Array.isArray(p) && (p.length===3 || p.length===4) && Number.isFinite(p[1]) && Number.isFinite(p[2])).map(([id,x,y,snap])=>[String(id),x,y,...(snap?[1]:[])]):[];}catch{list=[];}
      cardSpots.set(key,list);
    }
    return list;
  }
  function saveSpots(list) {
    const here=new Set(battlefieldCards().map(c=>String(c.cardId))),kept=list.filter(([id])=>here.has(id));
    cardSpots.set(spotKey(),kept);keep(spotKey(),JSON.stringify(kept));
  }
  const share=n=>Math.round(Math.max(0,Math.min(1,n))*1e4)/1e4;
  /* SNAP TO GRID (ROB-770; Rob, 2026-12-28: "I'd like to have the option in Camera to Snap to Grid On/Off, to enable free form placement and movement or a
     controlled placement"). On: a card let go settles in the nearest free cell of a grid laid as the rows are, and keeps to a cell at every size ([id, x, y, 1]).
     Off: it stays exactly where it is let go, over another card too. The switch rules the next card moved; it moves none itself. */
  const SNAP_KEY="cm-board-snap-v1", snapping=()=>stored(SNAP_KEY)!=="off";
  const cardIs=(id,type)=>!!battlefieldCards().find(c=>String(c.cardId)===String(id))?.types.includes(type);
  /* `ids`: one card, or every land of a stack, which stands as one. A land that left the stack since it was placed still has the stack's place: it is let go. */
  function placeCards(ids,x,y,snap=false) {
    const moved=new Set(ids.map(String)),was=new Set(spots().filter(p=>moved.has(p[0])).map(p=>`${p[1]}:${p[2]}`)),land=cardIs(ids[0],"Land");
    saveSpots([...spots().filter(p=>!moved.has(p[0]) && !(land && was.has(`${p[1]}:${p[2]}`) && cardIs(p[0],"Land"))),...ids.map(id=>[String(id),share(x),share(y),...(snap?[1]:[])])]);draw();
  }
  function unplace(...ids) {const gone=new Set(ids.map(String));if(spots().some(p=>gone.has(p[0])))saveSpots(spots().filter(p=>!gone.has(p[0])));}
  /* A card that left the battlefield is a new card when it comes back, and goes where a new card goes. A land that joined a placed stack stands with it, whichever of them leaves first. */
  function keepSpots() {
    if(view.spectator===true || !spots().length)return;
    const here=new Set(battlefieldCards().map(c=>String(c.cardId))),known=new Set(spots().map(p=>p[0])),joined=[];
    for(const {cards,at} of placedLands(controlledCards(view.seat).filter(c=>c.types.includes("Land"))))for(const c of cards)if(!known.has(String(c.cardId)))joined.push([at[0],[String(c.cardId),...at.slice(1)]]);
    if(!joined.length && spots().every(p=>here.has(p[0])))return;
    saveSpots(spots().flatMap(p=>[...joined.filter(([by])=>by===p[0]).map(([,spot])=>spot),p]));
  }
  /* The stacks of your lands that stand where you put them. A stack that splits (one land gets a counter, or an Aura) keeps its place with the larger part; the other goes back to the row. */
  function placedLands(lands) {
    const at=new Map(spots().map((p,i)=>[p[0],{p,i}])),taken=new Set();if(!at.size)return [];
    return landGroups(arrangedCards(lands,`${view.seat}:lands`)).map(cards=>({cards,last:cards.map(c=>at.get(String(c.cardId))).filter(Boolean).sort((a,b)=>b.i-a.i)[0]})).filter(g=>g.last)
      .sort((a,b)=>b.cards.length-a.cards.length).filter(({cards,last:{p}})=>{const key=`${cards[0].name}:${p[1]}:${p[2]}`;return !taken.has(key) && taken.add(key);})
      .sort((a,b)=>a.last.i-b.last.i).map(({cards,last})=>({cards,at:last.p}));
  }
  /* The placed cards, over their zone's own cell and never scrolled with its rows, and the one control that puts them all back. */
  function placedLayer(list,seat,{lands=false,control=true}={}) {
    if(!list.length)return '';
    return `<div class="cm-board-placed${lands?' is-lands':''}" data-card-section="${seat}:placed${lands?'-lands':''}" role="group" aria-label="${lands?'Lands':'Cards'} you placed, ${list.length}">${list.map(({html,at:[id,x,y,snap]})=>`<span class="cm-placed${carry?.id===id?' is-carried':''}"${snap?' data-snap':''} style="--fx:${x};--fy:${y}">${html}</span>`).join('')}${control?`<button type="button" class="cm-placed-reset" data-action="board-line-up" aria-label="Line up: every card of yours back in its row" title="Line up">⟲</button>`:''}</div>`;
  }
  const overlapArea=(a,b)=>Math.max(0,Math.min(a.l+a.w,b.l+b.w)-Math.max(a.l,b.l))*Math.max(0,Math.min(a.t+a.h,b.t+b.h)-Math.max(a.t,b.t));
  /* A zone of your mat in the mat's own pixels, and the cells a card `w` by `h` takes in it: the rows' own columns, a row's height apart. */
  function placeZone(grid,lands,w,h) {
    const zone=grid.querySelector(lands?':scope>.cm-board-lands':':scope>.cm-board-field');if(!zone || !zone.offsetWidth || !w || !h)return null;
    const W=zone.offsetWidth,H=parseFloat(grid.style.getPropertyValue(lands?'--lands-px':'--field-px')) || zone.offsetHeight,gap=Math.max(0,w*spacing()/100);
    const row=lands?zone.querySelector('[data-card-section]'):null,x0=zone.clientLeft+(row?row.offsetLeft+4:8),y0=zone.clientTop+(lands?5:8),dx=Math.ceil(w)+gap,dy=Math.ceil(h)+gap;
    const columns=Math.max(1,Math.floor((W-x0-w)/dx)+1),rows=Math.max(1,Math.floor((H-y0-h)/dy+.08)+1),cells=[];   /* a last row a hair too tall for the zone stands against its foot */
    for(let r=0;r<rows;r++)for(let c=0;c<columns;c++)cells.push({c,r,l:x0+c*dx,t:Math.min(y0+r*dy,Math.max(0,H-h)),w,h});
    return {l:zone.offsetLeft,t:zone.offsetTop,W,H,columns,rows,cells};
  }
  const nearest=(cells,x,y)=>cells.reduce((best,cell)=>{const far=Math.hypot(cell.l+cell.w/2-x,cell.t+cell.h/2-y);return !best || far<best.far-.01?{cell,far}:best;},null)?.cell ?? null;
  const freeOf=(boxes,least=.1)=>cell=>boxes.every(b=>overlapArea(cell,b)<=cell.w*cell.h*least);
  const boxIn=(grid,el)=>{let l=0,t=0,at=el;while(at && at!==grid){l+=at.offsetLeft-(at===el?0:at.scrollLeft);t+=at.offsetTop-(at===el?0:at.scrollTop);at=at.offsetParent;}return {l,t,w:el.offsetWidth,h:el.offsetHeight};};
  /* Each placed card where it stands at this size: a free one with its middle at its share of the zone, a snapped one in the nearest cell no snapped card before it has; always whole inside the zone. */
  function settlePlaced(layer) {
    const grid=layer.parentElement,lands=layer.classList.contains('is-lands'),zoneBc=lands?grid.querySelector(':scope>.cm-board-lands')?.style.getPropertyValue('--bc'):'';
    if(zoneBc)layer.style.setProperty('--bc',zoneBc);else layer.style.removeProperty('--bc');
    const all=[...layer.querySelectorAll(':scope>.cm-placed')].map(el=>{const face=el.querySelector('.cm-bcard');return {el,snap:el.hasAttribute('data-snap'),x:Number(el.style.getPropertyValue('--fx')),y:Number(el.style.getPropertyValue('--fy')),w:face.offsetWidth,h:face.offsetHeight,W:el.offsetWidth,H:el.offsetHeight};});
    const first=all[0],zone=first && placeZone(grid,lands,first.w,first.h),boxes=[];if(!zone)return [];
    for(const p of all) {
      const x=p.x*zone.W,y=p.y*zone.H,cell=p.snap?nearest(zone.cells.filter(freeOf(boxes.filter(b=>b.snap))),x,y) || nearest(zone.cells,x,y):{l:x-p.w/2,t:y-p.h/2};
      /* what is attached to it rises behind it: the card itself is at the foot of its group */
      const l=Math.max(0,Math.min(zone.W-p.W,cell.l)),t=Math.max(0,Math.min(zone.H-p.H,cell.t+p.h-p.H));
      p.el.style.left=`${l}px`;p.el.style.top=`${t}px`;boxes.push({l,t,w:p.W,h:p.H,snap:p.snap});
    }
    clearTidy(layer,zone,boxes);
    return boxes.map(b=>({...b,l:b.l+zone.l,t:b.t+zone.t}));
  }
  /* The Line up control keeps the zone's lower right corner, or the first other corner a pointer reaches, not under the hand, with no placed card in it: on a small mat it is larger than a card, and one under it could not be taken again. */
  function clearTidy(layer,zone,boxes) {
    const tidy=layer.querySelector(':scope>.cm-placed-reset');if(!tidy)return;
    const w=tidy.offsetWidth,h=tidy.offsetHeight,left=zone.W-w-4,top=zone.H-h-4,covers=at=>boxes.reduce((sum,b)=>sum+overlapArea({...at,w,h},b),0);
    const cells=[{l:left,t:top},{l:left,t:4},{l:4,t:top},{l:4,t:4}].map(c=>({...c,w,h})),seen=inSight(layer.parentElement,{...zone,cells});
    const at=cells.map(c=>({c,n:covers(c)+(seen(c)?0:zone.W*zone.H)})).reduce((a,b)=>b.n<a.n?b:a).c;
    Object.assign(tidy.style,at.l===left && at.t===top?{left:'',top:'',right:'',bottom:''}:{left:`${at.l}px`,top:`${at.t}px`,right:'auto',bottom:'auto'});
  }
  /* A card of a row is not left lying under a placed one: its cards step past the covered cells, onto a further row where this one has none to spare. */
  function clearOfPlaced(host) {
    for(const kid of host.querySelectorAll('[data-stepped]')){kid.style.removeProperty('grid-column-start');kid.style.removeProperty('grid-row-start');delete kid.dataset.stepped;}
    for(const layer of host.querySelectorAll('.cm-board-placed')){
      const lands=layer.classList.contains('is-lands'),field=layer.parentElement.querySelector(lands?':scope>.cm-board-lands':':scope>.cm-board-field');if(!field)continue;
      const placed=settlePlaced(layer);
      for(const section of field.querySelectorAll('[data-card-section]')){
        const kids=[...section.children],css=getComputedStyle(section),tracks=css.gridTemplateColumns.split(' ').map(parseFloat).filter(Number.isFinite),columns=tracks.length;
        if(!kids.length || !columns)continue;
        const w=kids[0].offsetWidth,h=kids[0].offsetHeight,left=field.offsetLeft+section.offsetLeft+(parseFloat(css.paddingLeft)||0),top=field.offsetTop+section.offsetTop+(parseFloat(css.paddingTop)||0)-field.scrollTop;
        const across=tracks[0]+(parseFloat(css.columnGap)||0),down=(parseFloat(css.gridAutoRows)||h)+(parseFloat(css.rowGap)||0);
        const covered=i=>{const cell={l:left+i%columns*across,t:top+Math.floor(i/columns)*down,w,h};return placed.some(p=>overlapArea(cell,p)>w*h*(p.snap?.1:.4));};
        /* The lands do not grow past their zone: with every cell of it taken, the rest stand where they would. */
        const most=lands?columns*Math.max(Math.ceil(kids.length/columns),Math.floor((field.offsetHeight-8)/down)):Infinity,free=[];
        for(let i=0;i<most && free.length<kids.length;i++)if(!covered(i))free.push(i);
        for(let i=0;free.length<kids.length;i++)if(!free.includes(i))free.push(i);
        if(free.every((at,i)=>at===i))continue;
        kids.forEach((kid,i)=>{kid.style.gridColumnStart=String(free[i]%columns+1);kid.style.gridRowStart=String(Math.floor(free[i]/columns)+1);kid.dataset.stepped='';});
      }
    }
  }
  const BATTLE_ROW=/:(creatures|others)$/;
  /* The row under a card being dragged on a phone, where a card is not placed: the one it is over, else, over bare battlefield,
     the nearest (the only one shown means the other). */
  function rowUnder(hit,y,seat) {
    const direct=hit?.closest?.('[data-card-section]');
    if(direct && BATTLE_ROW.test(direct.dataset.cardSection))return direct.dataset.cardSection.split(':')[0]===String(seat)?{name:direct.dataset.cardSection,el:direct}:null;
    const field=hit?.closest?.('.cm-board-field');
    if(!field || field.closest('[data-seat]')?.dataset.seat!==String(seat))return null;
    const groups=[...field.querySelectorAll('[data-card-group]')];
    if(!groups.length)return {name:`${seat}:creatures`,el:null};
    if(groups.length===1)return {name:`${seat}:${groups[0].dataset.cardGroup==='creatures'?'others':'creatures'}`,el:null};
    const near=groups.map(g=>{const r=g.getBoundingClientRect();return [Math.abs(y-(r.top+r.bottom)/2),g];}).sort((a,b)=>a[0]-b[0])[0][1];
    return {name:`${seat}:${near.dataset.cardGroup}`,el:near.querySelector('[data-card-section]')};
  }
  function moveToRow(id,row,targetId,after,ids=[id]) {
    unplace(...ids);
    if(BATTLE_ROW.test(row.name)){const moves=rowMoves();moves[id]=row.name.split(':')[1];keep(rowKey(),JSON.stringify(moves));}
    const key=cardOrderKey(row.name),order=(row.el?[...row.el.querySelectorAll('[data-arrange-card]')].map(el=>el.dataset.card):[]).filter(x=>x!==id),at=targetId?order.indexOf(targetId):-1;
    order.splice(at<0?order.length:at+(after?1:0),0,id);cardOrders.set(key,order);keep(key,JSON.stringify(order));
    draw();
  }
  /* TIDY: every card of yours back where the board lays it by itself: no place, no row and no order of the player's own. */
  const ownRows=()=>["creatures","others","lands"].map(row=>`${view.seat}:${row}`);
  const arranged=()=>spots().length>0 || Object.keys(rowMoves()).length>0 || ownRows().some(row=>{arrangedCards([],row);return cardOrders.get(cardOrderKey(row)).length>0;});
  function lineUp() {
    saveSpots([]);cardRows.set(rowKey(),{});keep(rowKey(),"{}");
    for(const row of ownRows()){const key=cardOrderKey(row);cardOrders.set(key,[]);keep(key,"[]");}
    draw();
  }
  function arrangedCards(cards,section) {
    const key=cardOrderKey(section);let order=cardOrders.get(key);
    if(!order){try{const parsed=JSON.parse(stored(key) || '[]');order=Array.isArray(parsed)?parsed.map(String):[];}catch{order=[];}cardOrders.set(key,order);}
    const ranked=new Map(order.map((id,i)=>[id,i]));
    return [...cards].sort((a,b)=>(ranked.get(String(a.cardId))??Infinity)-(ranked.get(String(b.cardId))??Infinity));
  }
  /* Only public state joins lands; tapped state changes a physical member, never the stack identity. */
  function landKey(c) {
    if(c.faceDown || !c.name || c.attachments?.length)return `object:${c.cardId}`;
    const ordered=value=>Array.isArray(value)?value.map(ordered):value && typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,ordered(value[k])])):value;
    const omitted=new Set(['cardId','tapped','printing','printingId','set','collectorNumber','image','imageUrl','why','undoable']);
    return JSON.stringify(ordered(Object.fromEntries(Object.entries(c).filter(([k])=>!omitted.has(k)))));
  }
  function landGroups(cards) {const groups=new Map();for(const c of cards){const key=landKey(c);if(groups.has(key))groups.get(key).push(c);else groups.set(key,[c]);}return [...groups.values()];}
  function landStack(cards) {
    if(cards.length===1)return withRiders(cards[0],card(cards[0],{arrange:true}));
    const top=cards[0],untapped=cards.filter(c=>!c.tapped).length,ids=cards.map(c=>c.cardId).join(','),undo=cards.map(c=>undoOffer(c.cardId)).find(Boolean);
    const face=card({...top,tapped:untapped===0},{where:'land-stack',arrange:true}).replace('<button ',`<button data-land-members="${ids}" `).replace(/aria-description="/,`aria-description="${untapped?`${untapped} untapped; double click taps the next copy`:'All tapped'}. `).replace(/aria-label="[^"]*"/,`aria-label="${e(top.name)}, ${cards.length} copies, ${untapped} untapped${untapped?'':' · All tapped'}"`);
    return `<span class="cm-land-stack${untapped===0?' is-tapped':''}" data-land-stack="${ids}" data-wf="W16">${cards.some(c=>c.tapped)&&untapped?'<span class="cm-land-tilted" aria-hidden="true"></span>':''}${face}<span class="cm-land-count" aria-hidden="true">×${cards.length} · ${untapped} untapped</span>${undo?undoButton(undo):''}</span>`;
  }
  function cardSection(cards,section,ghosts=[]) {const ordered=arrangedCards(cards,section);return `<div class="cm-board-cards" data-card-section="${section}">${section.endsWith(':lands')?landGroups(ordered).map(landStack).join(''):ordered.map(c=>withRiders(c,card(c,{arrange:true}))).join('')}${ghosts.map(controlGhost).join("")}</div>`;}

  function reorderCard(section,id,targetId,after=false) {
    const cards=[...section.querySelectorAll('[data-arrange-card]')],from=cards.find(el=>el.dataset.card===id),to=cards.find(el=>el.dataset.card===targetId);
    if(!from || from===to)return;
    const whole=el=>el && (el.closest('.cm-attach-group') || el.closest('.cm-card-slot,.cm-land-stack') || el);   /* a card moves with what is attached to it */
    const moving=whole(from),anchor=whole(to);
    if(anchor)section.insertBefore(moving,after ? anchor.nextSibling : anchor);else section.append(moving);
    const order=[...section.querySelectorAll('[data-arrange-card]')].map(el=>el.dataset.card),key=cardOrderKey(section.dataset.cardSection);
    cardOrders.set(key,order);keep(key,JSON.stringify(order));
  }
  function mat(p, {size = "focus", head = "top"} = {}) {
    const riding = ridingIds();   /* drawn with their hosts (withRiders), on the host's controller's mat */
    const i = p.playerId, you = isYou(i), z = p.zones, field = controlledCards(i).filter((c) => !riding.has(c.cardId));
    const ghosts = z.Battlefield.cards.filter(foreignControl);
    const lands = field.filter((c) => c.types.includes("Land"));
    const leadsBattlefield = c => c.types.includes("Creature") || c.types.includes("Planeswalker");
    const moves = you ? rowMoves() : {}, inCreatures = c => (moves[String(c.cardId)] ?? (leadsBattlefield(c) ? "creatures" : "others")) === "creatures";
    const placed = you && canPlace() && size !== "phone" ? new Set(spots().map(p => p[0])) : new Set(), stands = c => !c.types.includes("Land") && placed.has(String(c.cardId));
    const landsPlaced = you && canPlace() && size !== "phone" ? placedLands(lands) : [], landsStand = new Set(landsPlaced.flatMap((g) => g.cards.map((c) => c.cardId)));
    const fieldPlaced = spots().flatMap((at) => {const c = placed.has(at[0]) && field.find((c) => String(c.cardId) === at[0]); return c && stands(c) ? [{html: withRiders(c, card(c, {arrange: true})), at}] : [];});
    const creatures = field.filter((c) => !c.types.includes("Land") && !stands(c) && inCreatures(c));
    const other = field.filter((c) => !c.types.includes("Land") && !stands(c) && !inCreatures(c));
    const group = (label, cards) => {
      const references = ghosts.filter(c => !c.types.includes("Land") && leadsBattlefield(c) === (label === "Creatures"));
      /* STATIC WORDS ARE SAID, NOT SHOWN (ROB-674; Rob, 2026-12-21: "remove all of the labeling that you put on the map, such as
         no permanence yet, your hand, and similar. But just those that are static there"): a zone's name, a row's heading, an
         empty zone's sentence and a pile's name never change with the game, so they leave the mat and stay in the accessible
         name. What changes with the game stays in sight: a count, a life total, "Out of the game." */
      return cards.length || references.length ? `<div class="cm-board-group" role="group" aria-label="${e(label === "Creatures" && cards.some(c=>c.types.includes("Planeswalker")) ? "Creatures & planeswalkers" : label)}, ${cards.length}${references.length ? `, ${references.length} with other players` : ""}" data-card-group="${label === "Creatures" ? "creatures" : "others"}">${cardSection(cards,`${i}:${label === "Creatures" ? "creatures" : "others"}`,references)}</div>` : "";
    };
    const mana = p.mana.reduce((n, m) => n + m.amount, 0);
    const bare = size === "full" || size === "opp" || size === "side" || size === "phone";
    const active = view.state.turnPlayerId === i;
    const header = head === "none" ? "" : `<header class="cm-mat-head cm-seatboard-head">${seatHeader(p,{resources:size==='focus'})}</header>`;
    const body = `<div class="cm-mat-grid cm-seatboard-body"><i class="cm-zone-origin" data-zone-probe="o" aria-hidden="true"></i><i class="cm-zone-origin" data-zone-probe="x" aria-hidden="true"></i><i class="cm-zone-origin" data-zone-probe="y" aria-hidden="true"></i>
        <div class="cm-mat-zone cm-board-field" data-zone="battlefield" role="group" aria-label="Battlefield" data-zone-name="Battlefield">${group("Creatures", creatures)}${group("Artifacts & enchantments", other)}${!field.length && !ghosts.length ? (p.health.status === "lost" || departed(i) ? `<p class="cm-board-empty">Out of the game.</p>` : `<p class="cm-board-empty cm-sr-only">No permanents yet.</p>`) : ""}</div>${placedLayer(fieldPlaced, i)}
        <span class="cm-zone-divider" data-wf="W17">${grip('zones','Battlefield and lands divider: drag, arrows, or double click to reset',Math.round(zoneShare(i)*100),[20,Math.round(ZONE_MOST*100)],'horizontal',` data-zone-seat="${i}"`)}</span>
        ${size === "focus" ? `<span class="cm-side-divider">${grip('matside', 'Piles and History width: drag, arrows, or double click to reset', 0, [0, 50], 'vertical')}</span>` : ""}
        <div class="cm-mat-zone cm-board-lands" data-zone="lands" role="group" aria-label="Lands, ${lands.length}" data-zone-name="Lands, ${lands.length}">${cardSection(lands.filter((c) => !landsStand.has(c.cardId)),`${i}:lands`,ghosts.filter(c => c.types.includes("Land")))}</div>${placedLayer(landsPlaced.map(({cards, at}) => ({html: landStack(cards), at})), i, {lands: true, control: !fieldPlaced.length})}
        ${you && size!=='focus' ? `<span class="cm-board-chip">${mana} mana open · land drop ${p.landsPlayed ? "used" : "1 left"}</span>` : ""}
        ${pile("Command", z.Command, z.Command.cards[0])}${pile("Exile", z.Exile, z.Exile.cards.at(-1), {list: i})}
        ${size === "focus" ? historyBand('mat') : ""}
        ${pile("Library", z.Library, z.Library.cards?.[0] || null, {back: true, draw: you && !!view.decision && view.decision.kind === "draw" && view.status !== "finished"})}${pile("Graveyard", z.Graveyard, z.Graveyard.cards.at(-1), {list: i})}
      </div>`;
    const cls = `cm-mat ${size === "focus" ? "cm-board-mat" : "cm-seatboard"}${you ? " is-you" : ""}${head === "bottom" ? " is-bottom" : ""}${bare ? " is-bare" : ""}${active ? " is-active" : ""}`;
    return `<section class="${cls}" data-seat="${i}" data-fit="${size}" data-mat="${e(matOf(i))}"${markerAttrs(i, backStyle(i))} aria-label="${e(you ? "Your board" : `${p.name}'s board`)}">${head === "bottom" ? body + header : header + body}</section>`;
  }
  /* A tile past MINI_AT wide is a miniature of that seat's board (item 15): the same playmat at its smallest, only to
     look at (inert), the tile's own button over it. */
  function tile(p) {
    const i = p.playerId, commander = commanderOf(p), mini = paneWidth() >= MINI_AT;
    return `<div class="cm-board-tile${mini ? ' is-mini' : ''}${focus === i ? ' is-focus' : ''}${isYou(i) ? ' is-you' : ''}${view.state.turnPlayerId === i ? ' is-turn' : ''}" data-seat="${i}" style="--seat:${seatColor(i)}">
      ${mini ? `<div class="cm-board-mini" inert>${mat(p, {size:'mini',head:'none'})}</div>` : ''}<button type="button" class="cm-board-tile-main" data-action="board-focus" data-seat="${i}" aria-pressed="${focus === i}">${seatHeader(p,{interactive:false})}</button></div>`;
  }
  function boardsPane() {
    return `<nav class="cm-board-pane${paneShut ? " is-shut" : ""}" aria-label="Boards"><div class="cm-board-pane-head"><h3>Boards</h3>${chevToggle(paneShut, "board-pane", paneShut ? "Show the boards" : "Collapse the boards")}</div>${paneShut ? "" : players().map(tile).join("") + b("My board", "board-focus", {seat: String(view.seat)}, false) + `<button type="button" class="cm-board-coach-open" data-action="board-coach" aria-pressed="${coach.open}" aria-label="CrankMagic Coach">${COACH}Coach</button>`}</nav>`;
  }
  /* THE FULL SCREEN VIEW: the page given to the game. A slim rail; the others across the top, the big board across
     the foot -- yours, or whichever ⟳ Rotate has walked to -- with the step, Next and Pass over it and your hand along
     its bottom edge; at the side, every seat's vitals, the card under the pointer, and the log. */
  function fullView() {
    const s = view.state, me = players()[view.seat], big = players()[focus] || me, others = players().filter((p) => p.playerId !== big.playerId);
    /* The big board's corner, at the pill's head: whose it is and their vitals; when it is not yours, ⟳ and My board too. */
    const viewing = !isYou(big.playerId);
    /* Your own mat carries no card of you (Rob, 2026-10-28: "We already have this information in multiple places"); another seat's board keeps its. */
    const corner = !viewing ? "" : `<div class="cm-full-corner cm-full-viewing">${seatHeader(big)}<span class="cm-full-corner-name">Viewing ${e(big.name)}</span>
      ${ib("⟳", "board-rotate", "Rotate: the next seat's board", {by: "1"})}${b("My board", "board-focus", {seat: String(view.seat)}, false, {cls: "compact"})}</div>`;
    return stageView({corner, big, others});
  }
  /* A board's name, plain text above it: no container, no fill (Rob, 2026-10-28); bold in the turn's color for whose turn it is. */
  const boardName = (p) => `<span class="cm-stage-boardname${view.state.turnPlayerId === p.playerId ? " is-turn" : ""}">${monarchMark(p)}${e(seatLabel(p))}</span>`;
  /* FOCUS'S BOARD: the seat looked at, the largest 16:9 that fits between the others across the back and the hand, in the board's own layout: Battlefield and Lands, the
     piles card-sized at the right with the History between them. */
  function focusSlot(big) {
    const you = isYou(big.playerId);
    return `<div class="cm-stage-slot cm-stage-big${you ? " is-you" : ""}" data-seat="${big.playerId}" style="--seat:${seatColor(big.playerId)}">${boardName(big)}${mat(big, {size: "focus", head: "none"})}</div>`;
  }

  /* The latest wireframe: three seats across the back, the viewed seat's upright hand at the foot.
     Full screen always uses this surface; zero tilt is the flat view. */
  /* THE LIFE LIST, top left (Rob, 2026-10-26: "include the user (me) in the top left list of the 3 players and their life.
     Then indicate which player the turn is on by emboldening their row and putting one of the symbols ... as a small icon
     next to it"): you first, then the table in seat order; the seat whose turn it is in bold, after the turn symbol the
     seat cards use, smaller than the words. */
  /* Who holds priority, under the life totals (Rob, 2026-10-27: out of the top ribbon, which no longer says the turn either). */
  /* Rob, 2026-10-27: "remove the priority text entirely": who holds priority is a small blue dot at the right of that player's life
     (lifeList); what the table waits on, when it is not a question in the Actions pane, is said in the top ribbon. */
  function ribbonNote() {
    const w = waitingText(true);
    return w ? `<span class="cm-board-waiting" title="${e(w)}">${e(w)}</span>` : "";
  }
  function lifeList() {
    const ps = players(), mine = ps[view.seat], rows = [mine, ...ps.filter((p) => p && p !== mine)].filter(Boolean);
    return rows.map((p) => {const now = view.state.turnPlayerId === p.playerId;
      return `<span class="cm-stage-life${now ? " is-turn" : ""}" data-seat="${p.playerId}"${now ? ` aria-current="true" title="${isYou(p.playerId) ? "Your turn" : `${e(p.name)}'s turn`}"` : ""}>${now ? `<span class="cm-stage-life-turn" aria-hidden="true">${TURN_ICON}</span>` : ""}${monarchMark(p)}${e(seatLabel(p))} · <b>${p.health.life}</b>${view.state.priorityPlayerId === p.playerId ? `<i class="cm-stage-life-prio" role="img" aria-label="${isYou(p.playerId) ? "You hold" : `${e(p.name)} holds`} priority" title="${isYou(p.playerId) ? "Priority is with you" : `Priority is with ${e(p.name)}`}"></i>` : `<i class="cm-stage-life-prio is-off" aria-hidden="true"></i>`}${now ? `<span class="cm-sr-only">, ${isYou(p.playerId) ? "your" : "their"} turn</span>` : ""}</span>`;}).join("");
  }
  function stageView({corner, big, others}) {
    /* Focus's others are boards, each with only its name above it (Rob, 2026-10-28); 3D's keep their seat label. A double click on one focuses it. */
    const rear = others.map((p) => mode === "focus"
      ? `<section class="cm-stage-rear cm-flat-rear" data-seat="${p.playerId}" style="--seat:${seatColor(p.playerId)}">${boardName(p)}<div class="cm-stage-mini">${mat(p, {size: "opp", head: "none"})}</div></section>`
      : `<section class="cm-stage-rear" data-seat="${p.playerId}" style="--seat:${seatColor(p.playerId)}">
      <button type="button" class="cm-stage-seat-label" data-action="board-focus" data-seat="${p.playerId}" aria-label="View ${e(p.name)}'s board, ${p.health.life} life${isMonarch(p) ? ", the monarch" : ""}">${seatHeader(p,{interactive:false})}</button>
      <div class="cm-stage-mini">${mat(p, {size: "opp", head: "none"})}</div></section>`).join("");
    return `${boardHeader()}
      <div class="cm-full-mine cm-stage-region" aria-label="Tabletop" data-layout="stage">
        ${mode === "focus" ? `${rear}${focusSlot(big)}` : `${rear}<div class="cm-stage-front">${mat(big, {size: "full", head: "none"})}${corner}</div>`}
        <div class="cm-stage-caption${lifeShut ? ' is-shut' : ''}"><span class="cm-stage-turnrow"><span class="cm-board-turn" title="Turn ${view.state.turn} of the game, counting every player's${view.yourTurn ? `; your ${ordinal(view.yourTurn)} turn` : ''}">TURN ${view.state.turn}</span><button type="button" class="cm-stage-lifetoggle" data-action="board-life-toggle" aria-expanded="${!lifeShut}" aria-controls="cm-stage-life-list" aria-label="${lifeShut ? 'Show' : 'Hide'} the players' life totals" title="${lifeShut ? 'Show' : 'Hide'} the players' life totals"><svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${lifeShut ? 'M6 4l4 4-4 4' : 'M4 6l4 4 4-4'}"/></svg></button></span>${lifeShut ? '' : `<div class="cm-stage-life-list" id="cm-stage-life-list" role="group" aria-label="Player life totals">${lifeList()}</div>`}</div>
        ${stageEnabled() ? [0, 1, 2, 3].map((i) => `<span class="cm-stage-corner" data-corner="${i}" aria-hidden="true"></span>`).join("") : ""}
        ${mode === "focus" && !matMax ? `<span class="cm-mat-outline" aria-hidden="true"></span>${MAT_EDGES.map((k) => `<span class="cm-mat-handle" data-edge="${k}" aria-hidden="true"></span>`).join("")}` : ""}
        ${actionBar()}
        <span class="cm-stage-error">${e(stageError)}</span>${ask()}
      </div>
      ${stageHand(big)}
      ${boardDrawers()}`;
  }
  /* THE TURN'S ACTIONS, LARGE, OVER THE TABLE (Rob, 2026-10-21: "End Turn, Skip to End, and Draw Cards should all be done
     as larger action buttons that pop up above the table ... so that it's much more clearly prominent"): in Full screen
     the pass in its words for now (Draw card, Next step, Resolve ..., End turn, Pass), Resolve all, and Skip to end -- or
     Yield this turn -- stand at the top of the table, where the callouts are, rather than in the strip. They rise in as a
     question comes to you (`barSeen`: once a question, not at every redraw); while it is not yours, the pass is off. */
  let barSeen = null;
  /* WHY YOU ARE ASKED, IN WORDS (Linear ROB-733; Rob: always say what is targeted): another player's spell or ability and what
     it is aimed at (*Deputy of Detention* ⤳ *Mind Stone*), or who attacks you (*Llanowar Elves* ⚔ *You*). Each name a press from
     its card. `list`: the pairs; `text`: the same for a listener. */
  function whyAsked() {
    const d = view.decision;
    if (!d || d.kind !== "priority" || view.status === "finished" || view.spectator === true) return null;
    const stack = view.state.stack, top = stack[stack.length - 1];
    if (top) {
      if (isYou(top.playerId) || !top.aimed?.length) return null;
      const name = top.name || "A face-down spell";
      return {html: `${aimChip({kind: "object", id: top.cardId, name, zone: "stack"}, true)}${aimsHtml(top.aimed, true)}`,
        text: `${name} targets ${top.aimed.map((a) => (a.gone ? "something that has left" : a.kind === "player" && isYou(a.id) ? "you" : a.kind === "player" ? nameOf(a.id) : a.name || "a face-down card")).join(", ")}`};
    }
    if (view.state.phase !== "COMBAT_DECLARE_ATTACKERS") return null;
    const mine = combatAttacks().filter((a) => a.defender === view.seat && combatCard(a.attacker));
    if (!mine.length) return null;
    const shownAs = (id) => (combatCard(id).faceDown ? null : combatCard(id).name);
    const on = (a) => {const id = a.planeswalker ?? a.battle, card = id === undefined ? null : combatCard(id); return card ? {kind: "object", id, name: shownAs(id), zone: "battlefield"} : {kind: "player", id: view.seat};};
    const shown = mine.slice(0, 3), more = mine.length - shown.length;
    return {html: shown.map((a) => `<span class="cm-aims">${aimChip({kind: "object", id: a.attacker, name: shownAs(a.attacker), zone: "battlefield"}, true)}<i aria-hidden="true">⚔</i><span class="cm-sr-only"> attacking </span>${aimChip(on(a), true)}</span>`).join("") + (more ? `<span class="cm-aims">+${more}<span class="cm-sr-only"> more attacking</span></span>` : ""),
      text: `${shown.map((a) => `${combatName(combatCard(a.attacker))} attacks ${on(a).kind === "player" ? "you" : combatName(combatCard(on(a).id))}`).join(", ")}${more ? `, and ${more} more` : ""}`};
  }
  function actionBar() {
    if(decisionPopup())return "";
    if (view.spectator === true) return "";
    const swapping = swapBar();
    if (swapping) return swapping;
    const live = !!view.decision && view.status !== "finished", key = live ? `${view.matchId}:${view.decision.id}` : null;
    const fresh = key !== null && key !== barSeen;
    barSeen = key;
    const why = whyAsked(), buttons = `${stepBackButton("")}${passButton("")}${resolveAllButton("")}${skipControl(false, "")}`;
    return `<div class="cm-stage-actions${live ? " is-live" : ""}${fresh && !reduced() ? " is-rising" : ""}${why ? " has-why" : ""}" role="group" aria-label="Your actions">${why ? `<p class="cm-stage-why">${why.html}</p><div class="cm-stage-acts">${buttons}</div>` : buttons}</div>`;
  }
  /* Focus has no caption over the table: the turn and the priority stay in its ribbon. Only 3D moves them (Rob, 2026-10-27). */
  function boardHeader() {
    const me=players()[view.seat];
    const conn=status === "open" ? "" : `<span class="cm-board-conn">${status === "reconnecting" ? "Reconnecting…" : "Connecting…"}</span>`;
    const self = view.spectator === true
      ? `<span class="cm-stage-self cm-stage-watching" role="group" aria-label="Watching this game" title="You are watching; you hold no seat"><b>Watching</b>${table?.watching > 1 ? `<small>${table.watching} watching</small>` : ""}</span>`
      : `<span class="cm-stage-self" role="group" aria-label="${e(seatLabel(me))}, your seat" title="${e(seatLabel(me))}">${seatHeader(me)}</span>`;
    return `<header class="cm-stage-top">${self}<span class="cm-board-tools cm-board-turnsteps">${turnRibbon()}${stepsOpen ? stepsMenu() : ""}</span>${ribbonNote()}
      ${conn}${alsoButton()}${decisionPopup() || stageRail && !actionsShut ? "" : opens(ib("▸", "board-actions-open", "Open decision drawer", {}, {cls:"compact"}), false)}${cameraMenu()}${stageProfile(me)}${blocking() ? "" : combatStrip()}</header>`;
  }
  function boardDrawers() {
    const pending = view.decision && view.decision.kind !== 'draw' ? 1 : 0;
    return `<aside class="cm-stage-rail cm-drawer${stageRail ? ' is-open' : ''}" id="cm-actions-drawer" aria-label="Left drawer" ${stageRail ? '' : 'inert'}>${stageModules('left')}${boardsPane()}</aside>
      ${stageRail && !phone() ? `<span class="cm-board-panegrip">${grip('pane', 'Actions and boards width: drag, or use the arrow keys', paneWidth(), PANE, 'vertical')}</span>` : ''}
      <button type="button" class="cm-stage-handle cm-stage-left cm-drawer-tab${pending ? ' has-decision' : ''}" data-action="board-stage-rail"${decisionPopup() ? ' style="visibility:hidden" disabled' : ''} aria-expanded="${stageRail}" aria-controls="cm-actions-drawer" aria-label="${stageRail ? 'Collapse' : 'Expand'} Actions${pending ? ', a decision is waiting' : ''}"><span class="cm-tab-label">Actions</span>${pending ? '<i class="cm-tab-count" aria-hidden="true">1</i>' : ''}</button>
      <aside class="cm-full-side cm-stage-side cm-drawer${stageSide ? ' is-open' : ''}${chatOpen ? ' is-chat' : ''}" id="cm-stack-drawer" aria-label="The game" ${stageSide ? '' : 'inert'} style="--split:${Math.round(splitOf('side') * 100)}%">
      ${stageSide && !phone() ? `<span class="cm-board-panelgrip">${grip('panelw', 'The drawer width: drag, or use the arrow keys', panelWidth(), PANELW, 'vertical')}</span>` : ''}
      ${chatOpen ? '</aside>' : `<header><b>Stack & history</b>${paneEditing ? b('Choose modules…', 'board-modules-choose', {}, false, {cls:'compact'}) : ''}${ib('⚙', 'board-modules-edit', 'Arrange modules', {}, {pressed:paneEditing})}${ib('✕', 'board-stage-side', 'Close game panel')}</header>${stageModules('right')}</aside>`}
      ${stackTab()}${chatTab()}${!phone()&&historyOpen?historyMenu():''}`;
  }
  /* A GROUP OF ROWS UNDER A SMALL HEADING, in Table ▾ and Camera ▾ alike: one level deep, nothing opens sideways (ROB-724, D5). */
  const menuPart = (title, rows) => `<div class="cm-menu-part" role="group" aria-label="${title}"><p aria-hidden="true">${title}</p>${rows}</div>`;
  const dropRow = (glyph, label, action, data = {}, {danger = false, disabled = false} = {}) =>
    `<button type="button" class="v-button cm-menu-row${danger ? " is-danger" : ""}" data-action="${action}"${Object.entries(data).map(([k, v]) => ` data-${k}="${e(v)}"`).join("")}${disabled ? " disabled" : ""}><span class="cm-menu-glyph" aria-hidden="true">${glyph}</span><span>${e(label)}</span></button>`;
  /* TABLE ▾ IS WHAT YOU DO AT THIS TABLE, never a setting (ROB-724, D5). The Background and the drawer modules, which moved here
     from Camera (ROB-220; Luke's playtest: he could not find them), are in Settings ⚙, beside it in the header; the app's pages are
     in the account menu. Anyone seated may end the game for everyone (Rob, 2026-09-26), and is asked in place. */
  function tableMenu() {
    const over = view.status === "finished", watching = view.spectator === true;
    const end = watching ? "" : confirmEnd
      ? `<div class="cm-menu-ask" role="group" aria-labelledby="cm-end-ask"><p id="cm-end-ask">End the game for everyone? The record is kept.</p>${b("Keep playing", "board-end-cancel")}${b("End game", "board-end", {confirm: "1"}, true)}</div>`
      : dropRow("■", "End game for everyone", "board-end", {}, {danger: true, disabled: over});
    return `<div class="cm-table-menu"><button type="button" data-action="board-table-menu" aria-expanded="${tableMenuOpen}" aria-controls="cm-table-menu"${phone() ? ` aria-label="${W.Field}"` : ""}>${phone() ? `${W.short} ▾` : `${W.Field} ▾`}</button>${tableMenuOpen ? `<div id="cm-table-menu" class="cm-drop" role="group" aria-label="${W.Field}">
      ${menuPart("View", `${hud() ? maxItem() : ""}${dropRow("⏱", "History", "board-history")}`)}
      ${menuPart("This game", `${dropRow("§", "Game rules", "board-table-rules")}${dropRow("♥", "Vitals", "board-vitals")}${dropRow(COACH, "Recommended actions", "board-coach")}${dropRow("?", "Keys and help", "page-help", {help: "table"})}`)}
      ${menuPart("Leave", `${dropRow("⚑", "Concede", "board-concede", {}, {danger: true, disabled: over || watching || !!departed(view.seat)})}${dropRow("⇦", "Leave game", "board-leave-page")}${end}`)}</div>` : ""}</div>`;
  }
  /* CAMERA ▾: what you set by eye with the table in view, live, on this device, and nowhere else (ROB-724, D6). Each row reads
     glyph, name, slider, value. */
  function cameraRow(glyph, label, value, {min, max, data, name = label, unit = "%", title = ""}) {
    return `<label class="cm-camera-row"${title ? ` title="${e(title)}"` : ""}><span class="cm-menu-glyph" aria-hidden="true">${glyph}</span><span>${label}</span><input type="range" min="${min}" max="${max}" step="1" value="${value}" ${data} aria-label="${name}" aria-valuetext="${value}${unit}"><output>${value}${unit}</output></label>`;
  }
  function cameraMenu() {
    const zoom = Math.max(zoomLeast(), camera.zoom), parts = cameraOpen ? stageSliders() : null;
    return `${tableMenu()}<div class="cm-stage-camera"><button type="button" data-action="board-camera" aria-expanded="${cameraOpen}">Camera ▾</button>${cameraOpen ? `<div class="cm-drop" role="group" aria-label="Camera">
      ${menuPart("View", `${phone() ? "" : switcher()}<div class="cm-camera-seats"><span>View seats</span>${ib("◀", "board-rotate", "Previous seat", {by: "-1"})}${ib("▶", "board-rotate", "Next seat", {by: "1"})}</div>`)}
      ${menuPart("Camera", `${stageEnabled() ? cameraRow("◢", "Tilt", Math.round(camera.tilt), {min: 0, max: TILT_MAX, data: 'data-stage-camera="tilt"', name: `${W.Field} tilt`, unit: "°"}) : ""}${cameraRow("⌕", "Zoom", Math.round(zoom), {min: zoomLeast(), max: CAMERA_MAX, data: 'data-stage-camera="zoom"', name: `${W.Field} zoom`})}`)}
      ${menuPart("Sizes", `${cameraRow("▭", "Board cards", camera.cards, {min: 70, max: CAMERA_MAX, data: 'data-stage-camera="cards"'})}${parts.others}${parts.hand}${hudSlider()}`)}
      ${menuPart("Layout", `${parts.layout}${cameraRow("⋯", "Spacing", spacing(), {min: -70, max: 20, data: "data-board-spacing", name: "Card spacing"})}${phone() || view.spectator === true ? "" : `<div class="cm-camera-row cm-camera-snap"><span class="cm-menu-glyph" aria-hidden="true">⌗</span><span id="cm-camera-snap">Snap to grid</span><button type="button" role="switch" class="cm-set-switch" data-action="board-snap" aria-checked="${snapping()}" aria-labelledby="cm-camera-snap" title="On: a card you move settles in the nearest free place. Off: it stays exactly where you let go."><i></i></button><output>${snapping() ? "On" : "Off"}</output></div>${dropRow("⟲", "Tidy my cards", "board-line-up", {}, {disabled: !arranged()})}`}`)}
      <div class="cm-camera-foot"><span>Live · this device</span><button type="button" class="cm-stage-camera-reset" data-action="board-camera-reset" title="Every Camera setting back to its default">Reset camera</button></div></div>` : ""}</div>`;
  }
  /* ✋ the hand's cards (the wheel over the hand moves it too); in 3D ↕ the length of your
     side (Ctrl/⌘ + drag moves it too; 100% is the shortest, the most is the screen's foot). Named for the table until the rooms went (ROB-705). */
  /* The mat's width or height as a percent of its room at this window: the least it may be, the most (twice the room), and what it is. */
  function matSizeOf(axis) {
    const g = stageGeom, i = axis === "width" ? 0 : 1, k = i ? "height" : "width";
    if (!g?.flat || !g.room || !g.front) return [30, 200, 100];
    const most = Math.round(g.most[i] / g.room[k] * 100);
    return [Math.min(100, Math.ceil(g.least[i] / g.room[k] * 100)), most, Math.max(1, Math.min(most, Math.round(g.front[k] / g.room[k] * 100)))];
  }
  /* The mat's rectangle as it is laid out now, in flatGeometry's own terms: none while it is Max, or the stage is not Focus's. */
  function matRectDrawn() {
    const g = stageGeom, f = g?.front;
    if (!g?.flat || !f || !g.room || g.max) return null;
    return {x: f.x - g.width / 2, y: f.y - g.room.y, w: f.width, h: f.height, c: matRect?.c > 0 ? matRect.c : Math.min(f.width, f.height / (g.scale || 1) * 16 / 9)};   /* c: the width its cards are sized from, the fitted mat's, held as the mat is drawn out */
  }
  /* What is kept of a mat is what it is with the opponents' boards at 100: larger ones take from its room, and it keeps its share (CrankStage's `scale`, ROB-777). */
  const matAtRest = (r) => r && {...r, y: r.y / (stageGeom?.scale || 1), h: r.h / (stageGeom?.scale || 1)}, matRectNow = () => matAtRest(matRectDrawn());
  function setMatRect(now, {save = true} = {}) {
    const r = matAtRest(now);
    matRect = r ? {x: Math.round(r.x), y: Math.max(0, Math.round(r.y)), w: Math.round(r.w), h: Math.round(r.h), ...(r.c > 0 ? {c: Math.round(r.c)} : {})} : null;
    if (save) {if (matRect) keep(MAT_RECT_KEY, JSON.stringify(matRect)); else {try {localStorage.removeItem(MAT_RECT_KEY);} catch {/* nothing kept */}}}
    fit();
  }
  /* A slider's percent of the room: wider about the mat's own middle, taller downward (its top stays under the others' row). */
  function setMatSize(axis, percent, {save = true} = {}) {
    const r = matRectDrawn(), g = stageGeom; if (!r) return;
    const wide = axis === "width", i = wide ? 0 : 1, want = Math.max(g.least[i], Math.min(g.most[i], (wide ? g.room.width : g.room.height) * percent / 100));
    if (wide) {r.x -= (want - r.w) / 2; r.w = want;} else r.h = want;
    setMatRect(r, {save});
  }
  function stageSliders() {
    const [lo, hi] = C.cardScaleRange(), hand = scaleOf("hand"), g = stageGeom;
    const most = g ? 100 + Math.floor(g.reachMost / reachUnit(g) * 100) : 100 + Math.round(camera.reach * 100), long = g ? 100 + Math.round(g.reach / reachUnit(g) * 100) : 100 + Math.round(camera.reach * 100);
    const area = Math.round(camera.area);
    const othersRow = (k, glyph, label, title) => {const [least, most_, v] = othersOf(k); return cameraRow(glyph, label, v, {min: least, max: most_, data: `data-stage-others="${k}"`, title});};
    return {
      others: g?.others && !phone() ? `${othersRow("boards", "▤", "Opponent boards", "How much of the screen the other players' boards take from yours")}${othersRow("foes", "▯", "Opponent cards", "The size of the cards on the other players' boards")}` : "",
      hand: cameraRow("✋", "Hand cards", hand, {min: lo, max: hi, data: 'data-board-scale="hand"'}),
      layout: `${stageEnabled() ? cameraRow("↕", "My side", long, {min: 100, max: most, data: "data-stage-length", title: `The length of your side of the ${W.field}`}) : ""}${landDrawn() && !matMax ? cameraRow("▣", "Playable area", area, {min: areaRange()[0], max: areaRange()[2], data: "data-stage-area", title: "How much of the screen the boards take from the land around them"}) : ""}${mode === "focus" && !matMax ? ["width", "height"].map((axis) => {const [least, most_, v] = matSizeOf(axis);
        return cameraRow(axis === "width" ? "↔" : "↕", `Mat ${axis}`, v, {min: least, max: most_, data: `data-mat-size="${axis}"`, title: `Mat ${axis}, as a share of the room this window gives it`});}).join("") : ""}`,
    };
  }
  function stageProfile(me) {
    const initials=(me.name || 'Player').trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase();
    return `<div class="cm-stage-profile">${phone() ? "" : ib("⚙", "board-settings", "Settings", {}, {cls: "compact cm-settings-glyph"}).replace("<button ", '<button aria-haspopup="dialog" ')}${ib("✉", "send-feedback", "Send feedback", {}, {cls: "compact cm-feedback-glyph"})}<button type="button" class="cm-profile-avatar" data-action="board-profile" aria-label="Account menu" aria-haspopup="true" aria-controls="cm-user-menu" aria-expanded="${C.accountMenuOpen?.() || false}" title="${e(me.name)} · Account menu"><span aria-hidden="true">${e(initials)}</span></button></div>`;
  }
  /* THE MANA POOL (Rob, 2026-10-26: "a total sum of available mana ... all summed by the 5 colors + colorless with the
     number directly under the mana symbol, and 2 mana symbols per row, so 3 rows + 1 row above them of the 2 summary
     numbers"). The room says what each of your permanents could tap for (`manaSources`); the sums are made here.
       - Total mana: the most all of your mana sources make together, tapped or not, a source of either of two colors once
         ("a card that can tap for either or of 2 colors only counts as 1"), a Sol Ring twice, a Signet its two less the
         {1} it takes.
       - Available: the same of the sources you could tap now, with what is in your mana pool.
       - Under each symbol: how much of that color you could still have -- the pool's, and one for each untapped source
         that makes it; so a land of either of two colors counts under both, and tapped, both go down by one.
     A table that does not say (an older room) is counted from your basic lands alone, and says so. */
  const MANA_SIX = ["W", "U", "B", "R", "G", "C"], MANA_WORD = {W: "White", U: "Blue", B: "Black", R: "Red", G: "Green", C: "Colorless"};
  const BASIC_MANA = {Plains: "W", Island: "U", Swamp: "B", Mountain: "R", Forest: "G", Wastes: "C"};
  const manaSize = (m) => MANA_SIX.reduce((n, k) => n + (m?.[k] || 0), 0);
  /* Work with actual color balances, not mana value alone. Fund a paid activation from the pool and
     other sources, each at most once; the source being activated cannot fund itself. These are
     display calculations only: the room still offers and performs every actual activation/payment. */
  const freeWays = (s) => s.ways.filter((w) => !(w.pay > 0));
  const bestFree = (s) => Math.max(0, ...freeWays(s).map((w) => manaSize(w.mana)));
  const manaGain = (s) => Math.max(bestFree(s), ...s.ways.map((w) => manaSize(w.mana) - (w.pay || 0))) - bestFree(s);
  const addMana = (pool, mana) => Object.fromEntries(MANA_SIX.map((k) => [k, (pool[k] || 0) + (mana[k] || 0)]));
  function fundMana(sources, pool, way) {
    const need = way.payColors || {}, pay = way.pay || 0;
    const search = (left, held) => {
      const color = MANA_SIX.find((k) => (held[k] || 0) < (need[k] || 0));
      if (!color && manaSize(held) >= pay) {
        const after = {...held};
        let generic = pay;
        for (const k of MANA_SIX) {after[k] = (after[k] || 0) - (need[k] || 0); generic -= need[k] || 0;}
        for (const k of MANA_SIX) {const spent = Math.min(after[k], generic); after[k] -= spent; generic -= spent;}
        return {pool: after, left};
      }
      if (color && (held[color] || 0) + left.reduce((n, s) => n + Math.max(0, ...freeWays(s).map((w) => w.mana[color] || 0)), 0) < need[color]) return null;
      if (manaSize(held) + left.reduce((n, s) => n + bestFree(s), 0) < pay) return null;
      for (const source of left) for (const free of freeWays(source)) {
        if (color ? !(free.mana[color] > 0) : !manaSize(free.mana)) continue;
        const funded = search(left.filter((s) => s !== source), addMana(held, free.mana));
        if (funded) return funded;
      }
      return null;
    };
    // Preserve a source with a useful paid ability when an ordinary source can fund this one.
    return search([...sources].sort((a, b) => manaGain(a) - manaGain(b)), {...pool});
  }
  function netMana(sources, start = {}) {
    let left = [...sources], pool = {...start};
    const filters = sources.flatMap((source) => source.ways.filter((w) => w.pay > 0 && manaSize(w.mana) - w.pay > bestFree(source)).map((way) => ({source, way})))
      .sort((a, b) => a.way.pay - b.way.pay || manaSize(b.way.mana) - manaSize(a.way.mana));
    for (const {source, way} of filters) {
      if (!left.includes(source)) continue;
      const paid = fundMana(left.filter((s) => s !== source), pool, way);
      if (!paid) continue;
      left = paid.left;
      pool = addMana(paid.pool, way.mana);
    }
    return manaSize(pool) + left.reduce((n, s) => n + bestFree(s), 0);
  }
  function manaCounts(me) {
    const pool = Object.fromEntries(MANA_SIX.map((k) => [k, 0]));
    for (const m of me.mana || []) if (m.color in pool) pool[m.color] += m.amount;
    const known = Array.isArray(view.manaSources);
    const sources = known ? view.manaSources : me.zones.Battlefield.cards.filter((c) => BASIC_MANA[c.name]).map((c) => ({cardId: c.cardId, name: c.name, tapped: c.tapped, ready: !c.tapped, ways: [{mana: {[BASIC_MANA[c.name]]: 1}}]}));
    const ready = sources.filter((s) => s.ready).map((s) => ({...s, ways: s.ways.filter((w) => w.ready !== false)})), by = {...pool};
    ready.forEach((s, i) => {
      const ways = s.ways.filter((w) => !(w.pay > 0) || fundMana(ready.filter((_, j) => j !== i), pool, w));
      for (const k of MANA_SIX) by[k] += Math.max(0, ...ways.map((w) => w.mana[k] || 0));
    });
    return {known, total: netMana(sources), available: netMana(ready, pool), by};
  }
  function manaPool() {
    const me = players()[view.seat];
    if (!me) return "";
    const {known, total, available, by} = manaCounts(me);
    const cell = (k) => `<div class="cm-mana-cell${by[k] ? "" : " is-none"}" data-mana="${k}"><span class="cm-mana-glyph" aria-hidden="true">${C.mana(`{${k}}`)}</span><b aria-hidden="true">${by[k]}</b><span class="cm-sr-only">${MANA_WORD[k]}: ${by[k]}</span></div>`;
    return `<section class="cm-mana-pool" aria-label="Mana Pool">
      <div class="cm-mana-sums"><div data-mana-sum="total"><span>Total mana</span><b>${total}</b></div><div data-mana-sum="available"><span>Available</span><b>${available}</b></div></div>
      <div class="cm-mana-colors" role="group" aria-label="Available by color">${MANA_SIX.map(cell).join("")}</div>
      ${known ? "" : `<p class="cm-muted">From your basic lands only: this game does not say what your other cards tap for.</p>`}</section>`;
  }
  /* THE TABLE'S CHAT (Rob, 2026-10-28 and 2026-12-29; docs/ui-lane/lounge-contract.md §5) is crankmagic-chat.js's: what was said, the
     line being written, who is typing. The board gives it two places. Its own tab, under Stack, opens it at the drawer's
     place, the whole drawer long: the drawer is drawn empty there (`is-chat`), so the table makes the same room for it, and
     the panel, which no redraw touches, is laid over it (placeChat). And the Chat module, among the drawer's others. */
  function chatHeard(frame) {
    if (frame.type === "chat" && frame.message && !C.chat.isMine(frame.message)) {
      /* What the others say while the drawer is shut is counted on its tab. */
      if (!stageSide) chatUnread += 1;
      if (document.getElementById("cm-board") && typeof frame.message.text === "string") say(`${frame.message.name || "A player"} says: ${frame.message.text}`);   /* said by the board's one polite region, not a live region of the chat's own */
    }
    C.chat.heard(frame);
  }
  const chatToBottom = () => {const list = document.querySelector("#cm-board .cm-chat-list"); if (list && chatStick) list.scrollTop = list.scrollHeight; chatSeen();};
  document.addEventListener("scroll", (event) => {const t = event.target; if (t?.matches?.("#cm-board .cm-chat-list")) chatStick = t.scrollHeight - t.scrollTop - t.clientHeight < 40; if (t?.closest?.("#cm-board .cm-drawer")) chatSeen();}, true);
  /* The module counts as read only when its newest line is in sight: it may lie below the drawer's fold. */
  function chatSeen() {
    const line = document.querySelector("#cm-board .cm-drawer.is-open .cm-chat-line:last-child"), drawer = line?.closest(".cm-drawer");
    if (!line || !chatStick || !C.chat.unread()) return;
    const l = line.getBoundingClientRect(), d = drawer.getBoundingClientRect();
    if (l.height && l.top >= d.top && l.bottom <= Math.min(d.bottom, innerHeight)) C.chat.markRead();
  }
  /* A tab brought up to date as it stands, never replaced: the keyboard may be on it. */
  const drawnAs = new WeakMap();   /* a tab -> what it was last drawn from: the same again leaves it alone */
  function freshen(el, html) {
    if (drawnAs.get(el) === html) return;
    drawnAs.set(el, html);
    const made = document.createElement("template"); made.innerHTML = html;
    const now = made.content.firstElementChild;
    for (const {name, value} of now.attributes) if (el.getAttribute(name) !== value) el.setAttribute(name, value);
    if (el.innerHTML !== now.innerHTML) el.innerHTML = now.innerHTML;
  }
  /* The chat changed: the module and the tab's count are drawn again where they are, not the whole board. */
  function chatChanged() {
    const host = document.getElementById("cm-board"); if (!host || !view || C.chat.where !== "board") return;   /* a closed board stays on the page until the lobby is drawn over it */
    for (const was of host.querySelectorAll(".cm-module-body .cm-chat")) {
      const box = was.querySelector(".cm-chat-input"), caret = box === document.activeElement ? [box.selectionStart, box.selectionEnd] : null;
      was.outerHTML = C.chat.module();
      if (caret) {const now = host.querySelector(".cm-module-body .cm-chat-input"); now?.focus({preventScroll: true}); now?.setSelectionRange(...caret);}
    }
    const tabs = host.querySelector(".cm-stage-chat"); if (tabs) {freshen(tabs, chatTab()); placeChat();}
    const stack = host.querySelector(".cm-stage-right"); if (stack) freshen(stack, stackTab());
    chatToBottom();
  }
  C.chat?.on(chatChanged);
  if (C.chat) C.chat.sayOnBoard = (words) => say(words);
  globalThis.visualViewport?.addEventListener("resize", () => {if (chatOpen) placeChat();});
  /** The panel stands beside the board, and says who is typing over the board's socket. */
  function chatHere(written) {
    if (C.chat.where === "board") return;
    /* Someone writing in the lobby as the game took the page goes on writing: the chat stays open. */
    if (C.chat.mount("board") && written) {chatOpen = true; stageSide = true; if (phone()) stageRail = false;}
    C.chat.onClose = () => {actions["board-chat"](); document.querySelector("#cm-board .cm-stage-chat")?.focus({preventScroll: true});};
    C.chat.linkBy((frame) => {if (socket?.readyState === 1) socket.send(JSON.stringify(frame));});
  }
  const stackTab = () => {
    const count = view.state.stack.length, on = stageSide && !chatOpen, fresh = chatUnread && !stageSide;
    return `<button type="button" class="cm-stage-handle cm-stage-right cm-drawer-tab" data-action="board-stage-side" aria-expanded="${on}" aria-controls="cm-stack-drawer" aria-label="${on ? 'Collapse' : 'Expand'} Stack${count ? `, ${count} on the stack` : ''}${fresh ? `, ${chatUnread} new chat message${chatUnread === 1 ? "" : "s"}` : ''}"><span class="cm-tab-label">Stack</span>${count ? `<i class="cm-tab-count" aria-hidden="true">${count}</i>` : ''}${fresh ? `<i class="cm-tab-count cm-tab-chat" aria-hidden="true" title="New chat">${chatUnread}</i>` : ''}</button>`;
  };
  const chatTab = () => {
    const n = C.chat.unread();
    return `<button type="button" class="cm-stage-handle cm-stage-chat cm-drawer-tab${n ? " has-new" : ""}" data-action="board-chat" aria-expanded="${chatOpen}" aria-controls="cm-chat-panel" aria-label="${chatOpen ? "Close" : "Open"} chat${n ? `, ${n} new message${n === 1 ? "" : "s"}` : ""}"><span class="cm-tab-label">Chat</span>${n ? `<i class="cm-tab-count cm-chat-count" aria-hidden="true">${n > 99 ? "99+" : n}</i>` : ""}</button>`;
  };
  /* The Chat tab under Stack's (beside it on a phone), and the panel over the drawer's empty place. A question is never covered: the panel stands
     below it, beside it or above it, and where none of those has room only the row a line is written in is left, at the window's foot (`slim`), so
     the line and its caret stay. */
  const CHAT_LEAST = 190, CHAT_NARROW = 180, CHAT_SLIM = 48;
  let chatSize = "", askSeen = null;   /* the question measured, watched for a change of its size */
  const askWatch = globalThis.ResizeObserver ? new ResizeObserver(() => {if (chatOpen) placeChat();}) : null;
  /* WHAT OPENS OVER THE CHAT (2026-12-30: Camera's switches could not be pressed under it). The panel stands beside the board on the page, so it would lie
     over the board's own menus: their shape is cut out of it instead, where they are seen and pressed, and the rest of it stays. A menu shut is a
     size of nothing, which the one watcher hears; one put on the board itself, the other. */
  const OVER_CHAT = ".cm-drop, #cm-board-history, #cm-card-menu, #cm-pile-list, #cm-board-peek";
  const overWatch = globalThis.ResizeObserver ? new ResizeObserver(() => underMenus()) : null, boardWatch = globalThis.MutationObserver ? new MutationObserver(() => underMenus()) : null;
  let overSeen = [], boardSeen = null;
  function underMenus() {
    const host = document.getElementById("cm-board"), panel = C.chat?.panel; if (!host || !panel || C.chat.where !== "board") return;
    if (host !== boardSeen) {boardWatch?.disconnect(); boardSeen = host; boardWatch?.observe(host, {childList: true});}
    const menus = panel.hidden ? [] : [...host.querySelectorAll(OVER_CHAT)], p = panel.getBoundingClientRect(), holes = [];
    if (overWatch && (menus.length !== overSeen.length || menus.some((m, i) => m !== overSeen[i]))) {overWatch.disconnect(); overSeen = menus; for (const m of menus) overWatch.observe(m);}
    for (const m of menus) {
      const r = m.getBoundingClientRect(); let h = {l: Math.max(0, r.left - p.left), t: Math.max(0, r.top - p.top), r: Math.min(p.width, r.right - p.left), b: Math.min(p.height, r.bottom - p.top)};
      if (h.r <= h.l || h.b <= h.t) continue;
      /* Two that lie over each other are one hole: cut twice, the place they share would be filled again. */
      for (let i = holes.length; i--;) {const o = holes[i]; if (o.l < h.r && o.r > h.l && o.t < h.b && o.b > h.t) {holes.splice(i, 1); h = {l: Math.min(o.l, h.l), t: Math.min(o.t, h.t), r: Math.max(o.r, h.r), b: Math.max(o.b, h.b)}; i = holes.length;}}
      holes.push(h);
    }
    panel.style.clipPath = holes.length ? `path(evenodd, "M0 0H${p.width}V${p.height}H0Z${holes.map((h) => `M${h.l} ${h.t}H${h.r}V${h.b}H${h.l}Z`).join("")}")` : "";
  }
  /* The wheel over such a menu. The browser aims a press through the hole in the panel, but not a scroll: it takes a cut that is not one plain rectangle for the
     whole panel, and nothing moves. Where the two meet the menu is scrolled here; beside the chat, and by a finger, the browser does it. */
  document.addEventListener("wheel", (event) => {
    const panel = C.chat?.panel, menu = panel && !panel.hidden && panel.style.clipPath && event.target.closest?.(OVER_CHAT);
    if (!menu || event.defaultPrevented || event.ctrlKey || event.metaKey) return;
    const p = panel.getBoundingClientRect(); if (event.clientX < p.left || event.clientX > p.right || event.clientY < p.top || event.clientY > p.bottom) return;
    event.preventDefault();
    for (let el = event.target; el; el = el === menu ? null : el.parentElement) {
      if (el.scrollHeight <= el.clientHeight + 1 || !/auto|scroll/.test(getComputedStyle(el).overflowY)) continue;
      const was = el.scrollTop; el.scrollTop += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? el.clientHeight : 1);
      if (el.scrollTop !== was) return;   /* at its end: what holds it goes on */
    }
  }, {passive: false});
  function placeChat() {
    const host = document.getElementById("cm-board"), panel = C.chat.panel, tab = host?.querySelector(".cm-stage-chat"), stack = host?.querySelector(".cm-stage-right");
    if (tab && stack && !phone()) {tab.style.top = `${stack.offsetTop + stack.offsetHeight + 6}px`; tab.style.right = getComputedStyle(stack).right;}
    if (tab && !drawnAs.has(tab)) drawnAs.set(tab, chatTab());
    if (stack && !drawnAs.has(stack)) drawnAs.set(stack, stackTab());
    if (!panel || C.chat.where !== "board") return;
    const slot = chatOpen && host?.querySelector(".cm-stage-side.is-open.is-chat");
    if (!slot) {if (C.chat.open) C.chat.show(false); return;}
    if (!C.chat.open) C.chat.show(true);
    const s = slot.getBoundingClientRect(), question = host.querySelector(".cm-required-popup:not(.is-paused)"), ask = question?.getBoundingClientRect(), grip = phone() ? 0 : 12, seen = phone() && globalThis.visualViewport;
    /* A phone's keyboard lies over the page without shortening it: the panel ends at the keyboard's top, and starts higher for it. */
    let top = s.top, bottom = Math.min(s.bottom, innerHeight, seen ? seen.offsetTop + seen.height : Infinity), left = s.left + grip, slim = false;
    if (askWatch && question !== askSeen) {askWatch.disconnect(); askSeen = question; if (question) askWatch.observe(question);}
    if (bottom - top < CHAT_LEAST) top = Math.max(seen ? seen.offsetTop : 0, bottom - CHAT_LEAST * 1.5);
    if (ask?.height && ask.right > s.left && ask.left < s.right && ask.bottom > top && ask.top < bottom) {
      const under = bottom - ask.bottom - 8, over = ask.top - 8 - top;
      if (under >= CHAT_LEAST) top = ask.bottom + 8;
      else if (s.right - ask.right - 8 >= CHAT_NARROW) left = ask.right + 8;
      else if (over >= CHAT_LEAST) bottom = ask.top - 8;
      else {slim = true; if (bottom - ask.bottom < CHAT_SLIM && ask.top > bottom - ask.bottom) bottom = ask.top; top = bottom - CHAT_SLIM;}
    }
    Object.assign(panel.style, {left: `${left}px`, top: `${top}px`, width: `${s.right - left}px`, height: `${bottom - top}px`, bottom: "auto"});
    if (slim) panel.dataset.slim = "1"; else delete panel.dataset.slim;
    underMenus();
    /* Another height, or the messages back: the newest stay in sight. Last, and once: settling draws the tab, which comes here again. */
    const size = `${slim}|${Math.round(bottom - top)}`;
    if (size !== chatSize) {chatSize = size; C.chat.settle();}
  }
  function stageModules(side="right") {
    const ids = paneModules(side).filter(id=>id!=="actions" || !decisionPopup());
    if(side === "left" && !ids.length) return "";
    const bodies = {
      coach: () => coach.open ? `<div class="cm-module-coach-host"></div>` : `<p class="cm-muted">Ask about your board, hand, or the ${W.field}.</p>${b("Open AI Coach", "board-coach", {}, false, {cls:"compact"})}`,
      recommended: () => `<p class="cm-muted">Recommendations use your AI Coach conversation and its privacy settings.</p>${b("Recommend actions", "board-recommend", {}, false, {cls:"compact"})}`,
      chat: () => C.chat.module(),
      actions: () => !stageRail || actionsShut || /^mulligan:/.test(view.decision?.id || "") ? "" : actionsBody(),
      table: () => `<div class="cm-full-vitals">${players().map(p => `<div class="${view.state.turnPlayerId === p.playerId ? "is-turn" : ""}" data-seat="${p.playerId}" style="--seat:${seatColor(p.playerId)}"><span>${monarchMark(p)}${e(seatLabel(p))}${turnMark(p.playerId)}</span>${vitals(p, {big:true})}</div>`).join("")}</div>`,
      inspect: () => `<div id="cm-full-pick">${pickPanel()}</div>`,
      stack: () => stack({module:true}) || `<p class="cm-muted">The stack is empty.</p>`,
      history: () => historyBand('module') + eventCards(),
      resources: () => turnResources(),
      mana: () => manaPool(),
      counter: () => `<p class="cm-muted">Public battlefield counts · cards with two types count in both.</p>${players().map(p => `<details class="cm-module-counts"><summary>${e(seatLabel(p))}</summary><dl>${["Creature", "Artifact", "Enchantment", "Land", "Planeswalker"].map(type => `<div><dt>${type}s</dt><dd>${controlledCards(p.playerId).filter(c => c.types.includes(type)).length}</dd></div>`).join("")}</dl></details>`).join("")}`
    };
    return `<div class="cm-stage-modules" data-module-side="${side}" aria-label="${side === "left" ? "Left" : "Right"} drawer modules">${ids.map((id, i) => {
      const title = PANE_MODULES.find(([key]) => key === id)[1];
      const collapsed = id === 'actions' ? actionsShut : foldedModules.has(id);
      const h = moduleH(id), sized = !collapsed;
      return `<section class="cm-stage-module cm-disclosure${h && sized ? ' has-height' : ''}" data-module="${id}" aria-label="${title} module"${h && sized ? ` style="--module-h:${h}px"` : ''}>
        ${id==='coach' && coach.open && !collapsed?'':`<header><h3><button type="button" class="cm-module-toggle" data-action="${id==='actions'?'board-actions-toggle':'board-module-toggle'}" data-module="${id}" aria-expanded="${!collapsed}" aria-controls="cm-module-${id}">${id==='actions'?'Actions':title}<span aria-hidden="true">${collapsed?'▸':'▾'}</span></button></h3>
        ${paneEditing && id !== 'actions' ? `${ib('↑', 'board-module-move', `Move ${title} up`, {module:id, side, by:'-1'}, {disabled:i===0})}${ib('↓', 'board-module-move', `Move ${title} down`, {module:id, side, by:'1'}, {disabled:i===ids.length-1})}${ib('×', 'board-module-remove', `Remove ${title}`, {module:id, side})}` : ''}</header>`}
        <div class="cm-module-body" id="cm-module-${id}"${collapsed ? ' hidden' : ''}>${collapsed ? '' : bodies[id]()}</div>
        ${sized ? `<span class="cm-module-grip">${grip('modh', `${title} height: drag, or use the arrow keys; double-click for its own height`, h || MODH[0], MODH, 'horizontal', ` data-module-id="${id}"`)}</span>` : ''}</section>`;
    }).join("")}</div>`;
  }
  function stageHand(p) {
    const own = isYou(p.playerId), cards = own ? myHand() : [], n = own ? cards.length : p.zones.Hand.count;
    const limit = Math.max(1, handFit), indices = CrankStage.carousel(n, n>limit ? handStarts.get(p.playerId) || 0 : 0, limit), count = indices.length;
    const label = own ? "Your hand" : `${p.name}'s hand, ${n} cards`;
    const arrow = (direction) => `<button type="button" class="cm-stage-hand-arrow" data-action="board-hand-cycle" data-by="${direction}" data-seat="${p.playerId}" aria-label="${direction<0?"Previous":"Next"} hand card">${direction<0?"‹":"›"}</button>`;
    return `<div class="cm-stage-hand${handHidden ? " is-hidden" : ""}"><button type="button" class="cm-stage-hand-label" data-action="board-hand-toggle" aria-expanded="${!handHidden}" aria-label="${handHidden ? "Show" : "Hide"} ${own ? "your hand" : `${e(p.name)}'s hand`}, ${n} ${n === 1 ? "card" : "cards"}"><span class="cm-stage-hand-chevron" aria-hidden="true">${handHidden ? "▴" : "▾"}</span><b>${n}</b></button><section class="cm-stage-fan${own?"":" is-backs"}" aria-label="${e(label)}"${handHidden ? " hidden" : ""} style="--fan-count:${count};${backStyle(p.playerId)}">
      ${n>limit?arrow(-1):""}<div class="cm-stage-fan-cards">${indices.map((index,i)=>{
        /* STACKED LEFT OVER RIGHT (Rob, 2026-10-26: "The left side of each card should be under the next card"): the leftmost
           card is on top, and each card's left edge tucks under the card to its left, so the card you read first is whole. */
        const offset=i-(count-1)/2;
        return `<div class="cm-stage-fan-slot" data-hand-index="${index}" style="--fan-x:${offset};--fan-angle:${offset*3.5}deg;--fan-y:${Math.abs(offset)*Math.abs(offset)*2}px;z-index:${count-i}">${own?card(cards[index],{where:"hand"}):'<div class="cm-bcard is-back" aria-hidden="true"></div>'}</div>`;
      }).join("")}</div>${n>limit?arrow(1):""}
      ${n===0?'<span class="cm-stage-hand-empty cm-sr-only">No cards in hand</span>':""}</section></div>`;
  }
  /* THE ACTION POP-UP UNDER THE RIBBON (Rob, 2026-12-28: "I want that bar to be with some decent padding up centered on the top ribbon ... 15% down from the
     top"). In 3D its middle is BAR_AT of the window's height from the top, never nearer the ribbon than BAR_PAD at its tallest, and the other players' boards
     begin under it (CrankStage.geometry's `landTop`): from December 26 until this it lay over the stream. In Focus it was under the ribbon already. */
  const BAR_AT = .15, BAR_PAD = 10;
  let barTall = {key: "", h: 0};   /* the pop-up's tallest, held as Focus's top is */
  let flatTop = {key: "", top: 0};   /* where Focus's boards start, held (fitStage) */
  /* Where the action pop-up stands and how tall it is at its usual tallest (Focus's note in fitStage says what that is), read from one drawn unseen and taken away again. */
  function barProbe(region) {
    const probe = document.createElement("div"), both = document.createElement("span"), word = document.createElement("button"), line = document.createElement("small");
    probe.className = "cm-stage-actions"; probe.setAttribute("aria-hidden", "true"); probe.style.visibility = "hidden"; both.className = "cm-board-yield-control";
    word.type = "button"; word.className = "v-button"; word.tabIndex = -1; word.textContent = yieldWord(); line.textContent = yieldsRound() ? YIELD_STOPS : "Pass all priority; still choose";
    both.append(word, line); probe.append(both); region.append(probe);
    const at = {down: probe.offsetTop, tall: probe.offsetHeight};
    probe.remove();
    return at;
  }
  function fitStage(host) {
    const region = host.querySelector(".cm-stage-region");
    if (!region || !globalThis.CrankStage) {globalThis.CrankStage?.unmount(); return;}
    const big = players()[focus] || players()[view.seat];
    /* Focus is this stage without the canvas (`flat`), its boards above the hand's tray. */
    const flat = !stageEnabled();
    if (!stretch && !reachKept()) camera.reach = reachDefault();   /* nothing kept: a landscape's longest, a table's own length */
    /* The turn box keeps beside the left drawer, as the tab does; the drawers move nothing else. */
    const drawerL = host.querySelector(":scope > .cm-stage-rail.is-open")?.offsetWidth || 0;
    host.style.setProperty("--drawer-l", `${drawerL}px`);
    /* The action pop-up stands in the middle of what the drawers leave seen, and clear of the turn box, not behind a drawer or over the box. */
    const popup = region.querySelector(":scope > .cm-stage-actions");
    const at0 = region.getBoundingClientRect(), covered = [...host.querySelectorAll(":scope > .cm-stage-side.is-open, :scope > #cm-card-inspector")].reduce((n, el) => el.getClientRects().length ? Math.max(n, at0.right - el.getBoundingClientRect().left) : n, 0);
    if (popup) {
      const cap = region.querySelector(":scope > .cm-stage-caption")?.getBoundingClientRect(), half = popup.offsetWidth / 2;
      /* centered on the ribbon, and moved aside only as far as an open drawer, its tab or the turn box needs */
      const tabAt = (side) => {const b = host.querySelector(`.cm-stage-handle.cm-stage-${side}`)?.getBoundingClientRect(); return b?.width ? b : null;}, tl = tabAt("left"), tr = tabAt("right");
      const lo = Math.max(drawerL + half + 8, cap ? cap.right - at0.left + 12 + half : 0, tl ? tl.right - at0.left + half + 8 : 0), hi = Math.min(region.clientWidth - covered, tr ? tr.left - at0.left : Infinity) - half - 8;
      popup.style.left = `${Math.round(Math.max(lo > hi ? hi : lo, Math.min(hi, region.clientWidth / 2)))}px`;
    }
    /* Drawers lie over the stage and the hand and move neither: a flat table keeps its boards clear of where they lie, open or not (the 40px is the tab on each edge). */
    if (flat) {
      const railW = host.querySelector(":scope > .cm-stage-rail.is-open")?.offsetWidth, sideW = host.querySelector(":scope > .cm-stage-side.is-open")?.offsetWidth;
      if (railW) drawerW.left = railW; if (sideW) drawerW.right = sideW;
      const room = host.clientWidth * .4;
      gutter = {left: Math.round(Math.min(drawerW.left, room) + 40), right: Math.round(Math.min(drawerW.right, room) + 40)};
      host.style.setProperty("--gut-l", `${gutter.left}px`); host.style.setProperty("--gut-r", `${gutter.right}px`);
    } else {host.style.removeProperty("--gut-l"); host.style.removeProperty("--gut-r");}
    if (flat) fitFan(host);   /* the tray's height first: the boards are fitted above it */
    const tray = host.querySelector(":scope > .cm-stage-hand");
    /* WHAT LIES OVER THE STAGE'S TOP CORNERS (ROB-700). On a landscape the other players' boards rise to the top of the stage, where the turn box and the two
       drawers' tabs are: the row of their boards begins and ends clear of them (crankmagic-stage.js, `land.clear` and `land.clearRight`). They are taken where
       they are now: an open Actions drawer carries its tab and the turn box in over the stage, an open Stack drawer its tab, and the row gives way to them, so
       all three boards are seen whatever is open (Rob, 2026-12-25: "we should still be able to see the opponent's boards. Those don't disappear"). Your own
       board keeps its sides and its near edge; in a low window, where the narrower boards' name plates wrap and stand taller, its far edge gives them that
       (some 20px). All is back as it was when the drawer shuts. */
    const capBox = flat || !hud() ? null : region.querySelector(":scope > .cm-stage-caption")?.getBoundingClientRect();
    /* The turn box and the Actions tab are both at the left: what is cleared there is the farther right and the lower of the two. A tab's reach is from its own edge of the stage. */
    const tabBox = (side) => {const b = flat ? null : host.querySelector(`.cm-stage-handle.cm-stage-${side}`)?.getBoundingClientRect(); return b?.width ? {x: Math.round((side === "left" ? b.right - at0.left : at0.right - b.left) + 10), y: Math.round(b.bottom - at0.top + 6)} : null;};
    /* The boards begin under the action pop-up now, below the tabs and in some windows below the turn box: an open drawer is as tall as the stage, so it is
       what they keep clear of, all the way down. */
    const drawerFoot = (sel) => flat || !hud() ? 0 : Math.round((host.querySelector(`:scope > ${sel}.is-open`)?.getBoundingClientRect().bottom || at0.top) - at0.top);
    const footL = drawerFoot(".cm-stage-rail"), footR = drawerFoot(".cm-stage-side"), tabR = tabBox("right");
    const tabL = tabBox("left"), capClear = capBox?.width ? {x: Math.round(capBox.right - at0.left + 10), y: Math.round(capBox.bottom - at0.top + 6)} : null;
    const landClear = capClear || tabL ? {x: Math.max(capClear?.x || 0, tabL?.x || 0), y: Math.max(capClear?.y || 0, tabL?.y || 0, footL)} : null, landClearRight = tabR ? {x: tabR.x, y: Math.max(tabR.y, footR)} : null;
    const topKey = `${hudScale()}|${innerWidth <= 1100}`;
    let landTop = 0;
    if (!flat) {
      if (barTall.key !== topKey) {const h = barProbe(region).tall; barTall = h ? {key: topKey, h} : {key: "", h: Math.round(80 * hudScale() / 100)};}
      if (popup) barTall.h = Math.max(barTall.h, popup.offsetHeight);
      const mid = Math.round(Math.max(innerHeight * BAR_AT - at0.top, BAR_PAD + barTall.h / 2));
      region.style.setProperty("--land-bar-y", `${mid}px`); landTop = Math.ceil(mid + barTall.h / 2 + 6);
    } else region.style.removeProperty("--land-bar-y");
    const opts = {flat, landTop, reserve: flat ? Math.round((tray?.classList.contains("is-hidden") ? (tray.getBoundingClientRect().height || 0) : Math.min(tray?.getBoundingClientRect().height || 0, Number(tray?.dataset.base) || Infinity)) + 14) : 0, tilt: cameraTilt(), zoom: camera.zoom, pan: camera.pan, reach: camera.reach, boards: camera.boards, foes: camera.foes, area: areaNow(), landClear, landClearRight, rearMin:0, live: !!stretch, rotation: 0, cards: camera.cards, reduced: globalThis.CrankMotion?.reduced() ?? false,
      background: keptBackground(),
      mats: [big, ...players().filter((p) => p.playerId !== big.playerId)].map((p) => matOf(p.playerId)),
      rect: flat && hud() && !matMax ? matRect : null, max: flat && hud() && matMax,
      combat: view.state.phase?.startsWith("COMBAT_") ?? false, instant: view.state.stack.some((s) => /Instant/i.test(typeLineOf(s))),
      onReady() {stageError = ""; const el = document.querySelector(".cm-stage-error"); if (el) el.textContent = "";},
      onError(message) {stageError = message; const el = document.querySelector(".cm-stage-error"); if (el) el.textContent = `${message} Choose ${W.playmat} in Camera ▾ if graphics are unavailable.`; say(`${message} Choose ${W.playmat} in Camera ▾ if graphics are unavailable.`);}};
    if (flat) {
      opts.background = ""; opts.table = "";
      /* The boards start below the action pop-up, and the turn box top left is not drawn over a board's name. */
      const caption = host.querySelector(":scope .cm-stage-caption"), at = region.getBoundingClientRect();
      /* Focus's boards start under the action pop-up (the 3D view's others are far enough back to lie under it). */
      const barEl = host.querySelector(":scope .cm-stage-actions");
      /* THE TOP HOLDS (ROB-697; Rob, 2026-12-25, of Focus: "Switching between players when drawers open and close with pop-ups"). The boards start under
         the action pop-up, whose bottom was measured at every layout; a prompt that must be answered takes the pop-up away, and every board rose 2px (more
         with a larger HUD) until it was answered. The top is now held for this size of the HUD's words and this width of window (the pop-up's buttons are
         smaller under 1100px): it starts as where the pop-up ends at its usual tallest, a button with a line of words under it ("Yield this turn", shown
         whenever another player has the turn; without this every board dropped 20px then and rose again on your own turn), read once from one that is
         drawn unseen and taken away again, so a board that opens on a prompt is already where it stays; a pop-up taller still moves it down, and it is
         not given back when the pop-up goes or shortens. Read from the pop-up's own box, which its rise does not move. */
      if (flatTop.key !== topKey) {
        const {down, tall} = barProbe(region);
        flatTop = tall ? {key: topKey, top: down + tall + region.clientTop + 6} : {key: "", top: Math.round(76 * hudScale() / 100)};
      }
      if (barEl) flatTop.top = Math.max(flatTop.top, barEl.offsetTop + barEl.offsetHeight + region.clientTop + 6);
      opts.top = flatTop.top;
      opts.padL = caption ? Math.ceil(caption.getBoundingClientRect().width + 54) : 0;
      const nameEl = region.querySelector(".cm-stage-boardname");
      opts.labelH = Math.ceil((nameEl?.offsetHeight || Math.round(22 * hudScale() / 100)) + 4);
      const drawer = (sel) => host.querySelector(`:scope > ${sel}.is-open`)?.getBoundingClientRect(), rail = drawer(".cm-stage-rail"), sideAt = drawer(".cm-stage-side");
      opts.clearL = Math.ceil(Math.max(caption ? caption.getBoundingClientRect().right - at.left + 8 : 0, rail?.width ? rail.right - at.left + 8 : 0));
      opts.clearR = sideAt?.width ? Math.ceil(at.right - sideAt.left + 8) : 0;
      opts.capB = caption ? Math.ceil(caption.getBoundingClientRect().bottom - at.top + 6) : 0;
    }
    host.toggleAttribute("data-max", matMax);
    if (!flat) fitFight(region.getBoundingClientRect(), opts);
    if (!flat) Object.assign(opts, fightOpts(opts));   /* the camera into the fight (ROB-369) */
    CrankStage.mount(region, opts);
    /* On a landscape the other players' cards are sized to stand over their name plate (ROB-700; REAR_ROWS, crankmagic-stage.js): what the plate and the gap over it take. */
    const onLand = !flat && region.hasAttribute("data-land");
    const plateNow = () => onLand ? Math.max(0, ...[...region.querySelectorAll(".cm-stage-rear")].map((rear) => {const label = rear.querySelector(".cm-stage-seat-label"); return label ? label.offsetHeight + (parseFloat(getComputedStyle(rear).rowGap) || 0) : 0;})) : 0;
    opts.rearLabel = plateNow();
    opts.rearCard = flat ? 0 : Math.max(0, ...[...region.querySelectorAll(".cm-stage-rear .cm-mat")].map((m) => parseFloat(m.style.getPropertyValue("--caption-card-min")) || 0));
    opts.frontMin = onLand ? frontNeed(region) : 0;
    stageGeom = CrankStage.layout(region.getBoundingClientRect(), opts) || null;
    /* Standard, with nothing kept: the fitted mat of this first layout is held, so the window and the drawers size it no more (ROB-697). Not while the full
       screen is still being left: the window is not yet the size it will be. */
    if (flat && !matMax && !matRect && !document.fullscreenElement && hud() && stageGeom?.flat) matRect = matRectNow();
    // A scaled seat label must leave a complete card row on its rear mat. Keep the original
    // projection unless the measured label and raster cannot fit their allocated rear surface.
    // On a landscape it leaves every row (ROB-700): the tallest plate, and the rows at the smallest card a board may draw.
    // A plate is measured again once the boards are laid: on a narrower board its words wrap, and it is taller.
    const plate=plateNow();
    const rearMin=Math.max(0,...[...region.querySelectorAll('.cm-stage-rear')].map(rear=>{
      const grid=rear.querySelector('.cm-mat-grid'),label=rear.querySelector('.cm-stage-seat-label');if(!grid)return 0;
      const css=getComputedStyle(grid),gap=parseFloat(getComputedStyle(rear).rowGap)||0;
      if(onLand)return plate+CrankStage.REAR_ROWS[0]+CrankStage.REAR_ROWS[1]*Math.max(18,parseFloat(rear.querySelector('.cm-mat')?.style.getPropertyValue('--caption-card-min'))||0);
      const raster=Math.max(0,...[...grid.querySelectorAll('.cm-bcard')].map(card=>card.offsetHeight));
      return (label?.offsetHeight||0)+gap+raster+(parseFloat(css.paddingTop)||0)+(parseFloat(css.paddingBottom)||0)+4;
    }));
    const low=stageGeom?.others?.rest<rearMin;   /* what they are at 100: a board made larger stands on what its rows need, not in its place */
    if(!flat&&region.querySelector('.cm-stage-rear')&&(plate!==opts.rearLabel||low)){opts.rearLabel=plate;if(low)opts.rearMin=rearMin;stageGeom=CrankStage.layout(region.getBoundingClientRect(),opts)||stageGeom;}
    for (const h of region.querySelectorAll(".cm-stage-corner")) {const i = Number(h.dataset.corner), q = cornerQuad(); h.hidden = !q; if (q) {h.style.left = `${q[i * 2].toFixed(1)}px`; h.style.top = `${q[i * 2 + 1].toFixed(1)}px`;}}
    placeMatControls(host, region);
    const length = host.querySelector("[data-stage-length]");
    if (stageGeom && length) {const most = 100 + Math.floor(stageGeom.reachMost / reachUnit(stageGeom) * 100), v = 100 + Math.round(stageGeom.reach / reachUnit(stageGeom) * 100); length.max = String(most); length.value = String(v); length.setAttribute("aria-valuetext", `${v}%`); length.parentElement.querySelector("output").textContent = `${v}%`;}
    if (stageGeom) for (const el of host.querySelectorAll("[data-stage-others]")) {
      const [least, most, v] = othersOf(el.dataset.stageOthers); el.min = String(least); el.max = String(most); el.value = String(v);
      el.setAttribute("aria-valuetext", `${v}%`); el.parentElement.querySelector("output").textContent = `${v}%`;
    }
    fitFan(host);
  }
  /* Focus's eight handles on the mat's corners and along its sides, set from the geometry as the 3D corners are; and Camera's two sliders of its size. */
  function placeMatControls(host, region) {
    const q = stageGeom?.front?.quad;
    const handles = region.querySelectorAll(":scope > .cm-mat-handle"), outline = region.querySelector(":scope > .cm-mat-outline");
    if (handles.length && q) {
      const [x0, y0, x1, , , y2] = q, C = 22, T = 10, set = (el, x, y, w, h) => {el.style.left = `${x.toFixed(1)}px`; el.style.top = `${y.toFixed(1)}px`; el.style.width = `${Math.max(0, w).toFixed(1)}px`; el.style.height = `${Math.max(0, h).toFixed(1)}px`;};
      if (outline) set(outline, x0 - 2, y0 - 2, x1 - x0 + 4, y2 - y0 + 4);
      for (const el of handles) {
        const k = el.dataset.edge;
        if (k.length === 2) set(el, (k[1] === "w" ? x0 : x1) - C / 2, (k[0] === "n" ? y0 : y2) - C / 2, C, C);
        else if (k === "n" || k === "s") set(el, x0 + C / 2, (k === "n" ? y0 : y2) - T / 2, x1 - x0 - C, T);
        else set(el, (k === "w" ? x0 : x1) - T / 2, y0 + C / 2, T, y2 - y0 - C);
      }
    }
    for (const el of host.querySelectorAll("[data-mat-size]")) {
      const [lo, hi, v] = matSizeOf(el.dataset.matSize);
      el.min = String(lo); el.max = String(hi); el.value = String(v); el.setAttribute("aria-valuetext", `${v}%`); el.parentElement.querySelector("output").textContent = `${v}%`;
    }
  }
  /* THE 3D HAND'S SIZE is Hand cards (SCALE_KEY.hand), as in the other views: the wheel over it, Camera's ✋ slider and
     Tools' card size all move the one value. At 100% it is the size it always was -- 190px, or less where the window is
     short or narrow -- and the rest is in proportion, its smallest (60%) never under 84px, where a card's name is 10px
     (.cm-bcard-name is 12% of the card), its largest no taller than 60% of the table's height. A fan too wide for the
     window closes up, each card still showing 40% of its width (its name), rather than running off the screen. The cards
     stand on the tray's foot, so the tray grows upward with them. */
  /* In 3D, what the drawers take of the hand's width while the chat is open: it lies over the board, so a card under it could not be reached. */
  function handClear(host) {
    const chat = phone() ? null : host.querySelector(":scope > .cm-stage-side.is-open.is-chat"); if (!chat) return null;
    return {left: host.querySelector(":scope > .cm-stage-rail.is-open")?.offsetWidth || 0, right: chat.offsetWidth};
  }
  function fitFan(host) {
    const tray = host.querySelector(".cm-stage-hand"), fan = tray?.querySelector(".cm-stage-fan");
    if (!tray || !fan) return;
    /* Put away, the hand is its tab alone. */
    if (tray.classList.contains("is-hidden")) {tray.style.left = tray.style.right = ""; tray.style.height = `${Math.ceil(tray.querySelector(".cm-stage-hand-label")?.offsetHeight || 32)}px`; return;}
    /* Focus keeps its boards above the hand, so its hand is the smaller (the Hand cards slider makes it larger). */
    const flatHand = !stageEnabled(), k = scaleOf("hand") / 100, base = flatHand ? Math.max(170, Math.min(250, innerHeight * .25)) : Math.max(220, Math.min(330, innerHeight * .34)), over = flatHand ? null : handClear(host), whole = (over ? host.clientWidth : tray.clientWidth) - (flatHand ? gutter.left + gutter.right : 0), between = over ? whole - over.left - over.right : whole;
    const room = host.clientHeight - (host.querySelector(".cm-stage-top")?.offsetHeight || 58), count = Math.max(1, Number(fan.style.getPropertyValue("--fan-count")) || 1);
    const restAt = (wide) => Math.min(190, (base - 24) * 5 / 7, (wide - 110) / 6.1), spread = (count - 1) / 2, tallest = (room * .6 - 24) * 5 / 7;
    /* THE HAND SHOWS WHAT FITS (Rob, 2026-10-26: "Increase cards in hand dynamically based on zoom ... I should be able
       to see at least 9"): at the hand's own card size, as many cards as the tray holds with a little more overlap than
       seven take, never fewer than the seven it always showed. The window, the browser's zoom and Hand cards all change it; a change draws
       the hand again once. */
    const natural = Math.max(84, Math.min(restAt(between) * k, tallest)), fits = Math.max(7, Math.floor(2 * (between / 2 - 60 - natural * .77) / (natural * .62)) + 1);
    /* Drawn again only when that changes what is shown: a hand longer than the fewer of the two. */
    if (fits !== handFit) {const n = players()[view.seat]?.zones.Hand.count || 0, was = handFit; handFit = fits; if (n > Math.min(was, fits)) requestAnimationFrame(() => {if (view) draw();});}
    const sized = (wide) => {
      const hc = Math.round(Math.max(84, Math.min(restAt(wide) * k, tallest, (wide / 2 - 60) / (spread * .4 + .77)))), step = spread ? Math.min(hc * .76, (wide / 2 - 60 - hc * .77) / spread) : hc * .76;
      return {hc, step, half: spread * step + hc * .77};
    };
    /* Beside the open chat the hand moves only as far as its cards need, and is made smaller only where they do not fit between the drawers: what it does not have to cover stays free to place a card on. */
    let {hc, step, half} = sized(whole);
    if (over) {
      const edge = fan.parentElement.querySelector(".cm-stage-hand-arrow") ? 60 : 8;
      if (2 * (half + edge) > between) ({hc, step, half} = sized(between));
      const low = over.left + half + edge, high = whole - over.right - half - edge, middle = low > high ? (low + high) / 2 : Math.max(low, Math.min(high, whole / 2));
      tray.style.left = `${Math.max(0, 2 * middle - whole)}px`; tray.style.right = `${Math.max(0, whole - 2 * middle)}px`;
    } else {tray.style.left = ""; tray.style.right = "";}
    tray.dataset.base = String(Math.round(base));   /* the boards are laid out above the hand's own height, so a larger Hand cards setting never shrinks them */
    tray.style.height = `${Math.round(Math.max(base, hc * 1.4 + 24))}px`;
    tray.style.setProperty("--hc", `${hc}px`);
    fan.style.setProperty("--fan-step", `${step.toFixed(1)}px`);
    fan.style.setProperty("--fan-half", `${half.toFixed(1)}px`);
  }
  function pickPanel() {
    const id = hover ?? selected, pick = id === null ? null : findCard(id);
    if (!pick || !pick.name) return `<p class="cm-full-pick-empty cm-muted">Hover a card to read it here; click one to keep it.</p>`;
    return `<section class="cm-full-pick" aria-label="${e(pick.name)}">${card(pick, {where: "pick", action: "board-zoom-open"})}<div class="cm-board-options">${withManaRow(optionsFor(pick.cardId), (o) => `<button type="button" class="v-button compact primary" data-action="board-option" data-index="${o.index}"${sending ? " disabled" : ""}>${sayHtml(o)}</button>`) || (pick.why ? `<p class="cm-muted cm-hand-why">${e(pick.why)}</p>` : "")}</div></section>`;
  }
  function drawPick() {const el = document.getElementById("cm-full-pick"); if (el && view) el.innerHTML = pickPanel();}
  /* TABLE VITALS (the handoff's 560px dialog): every seat's life and poison, and every commander's damage to
     every other seat, "n / 21" with its bar; the commander's own seat reads "—". */
  function tableVitals() {
    const ps = players(), head = `<div role="row" class="is-head"><span role="columnheader"></span>${ps.map((p) => `<span role="columnheader">${e(isYou(p.playerId) ? "You" : p.name)}</span>`).join("")}</div>`;
    /* a heart for life, a skull and crossbones for poison, nothing for commander damage (item 9) */
    const row = (label, cells, name = "") => `<div role="row"><span role="rowheader"${name ? ` class="cm-vitals-icon" aria-label="${e(name)}" title="${e(name)}"` : ""}>${e(label)}</span>${cells.map((c) => `<span role="cell">${c}</span>`).join("")}</div>`;
    const rows = [row("♥", ps.map((p) => `<b>${p.health.life}</b>`), "Life"), row("☠", ps.map((p) => `${p.health.poison} / 10`), "Poison")];
    /* A row for each commander, not each seat: partners are two commanders, and 21 is from ONE of them (CR 903.10a). */
    const known = new Set();
    const cells = (key, seat) => ps.map((t) => {
      if (t.playerId === seat) return "—";
      const n = (t.health.commanderDamage || {})[key] || 0;
      return `${n} / 21<i class="cm-vitals-meter" style="--fill:${Math.min(1, n / 21)};--seat:${seat === null ? SEAT_COLORS[0] : seatColor(seat)}"></i>`;
    });
    for (const src of ps) {
      for (const c of visibleCards(src).filter((x) => x.commander)) {
        const key = keyOf(c);
        if (known.has(key)) continue;
        known.add(key);
        rows.push(row(`From ${c.name || `${src.name}'s commander`}`, cells(key, src.playerId)));
      }
    }
    /* A commander out of sight (in a hand or a library) still has its tally, and its key still says whose it is. */
    const unknown = [...new Set(ps.flatMap((t) => Object.keys(t.health.commanderDamage || {})))].filter((key) => !known.has(key));
    for (const key of unknown) {
      const seat = commanderSeat(key), owner = ps.find((p) => p.playerId === seat);
      rows.push(row(owner ? `From ${owner.name}'s commander, out of sight` : "From a commander out of sight", cells(key, seat)));
    }
    C.modal("Vitals", `<div class="cm-table-vitals" role="table" aria-label="Vitals" style="--cols:${ps.length}">${head}${rows.join("")}</div>
      <p class="cm-muted">A player loses at 0 life, at 10 poison, or at 21 combat damage from one commander.</p><div class="cm-form-footer">${b("Close", "close", {}, true)}</div>`);
  }
  /* THE WHOLE GAME'S HISTORY (ROB-332; Rob, 2026-10-30: "Full game history needs to be shown in the history pane, not just the most
     recent during the game. I should be able to scroll back at any time in the game and see everything that's happened"). A view carries
     the newest lines (`view.history`, each with its `seq`, 0 the game's first); older ones are asked for over the socket
     ({type: "history", before: seq}) and answered to this seat alone ({type: "history", lines, first}). The lines the board holds are
     kept by `seq`, so a line a view sends again (a draw that grew) replaces its own, the lines asked for stay when the next view
     comes, and a view that begins past what is held (many turns in one go) starts the store again from itself: what is above it is
     one "Load earlier" away. docs/ui-lane/history-and-targets-contract.md, §3. */
  const hist = {matchId: null, bySeq: new Map(), first: 0, asking: false, old: false};
  const HISTORY_PAGE = 100;
  const histMin = () => (hist.bySeq.size ? Math.min(...hist.bySeq.keys()) : 0);
  const histMax = () => (hist.bySeq.size ? Math.max(...hist.bySeq.keys()) : -1);
  function mergeHistory(next) {
    const incoming = Array.isArray(next.history) ? next.history : [];
    if (hist.matchId !== next.matchId) Object.assign(hist, {matchId: next.matchId, bySeq: new Map(), asking: false});
    /* A room that does not number its lines (one from before ROB-332): the view is all there is, as it was. */
    hist.old = incoming.length > 0 && !incoming.every((l) => Number.isInteger(l.seq));
    if (hist.old) {hist.bySeq = new Map(incoming.map((l, i) => [i, {...l, seq: i}])); hist.first = 0; return;}
    if (incoming.length && hist.bySeq.size && incoming[0].seq > histMax() + 1) hist.bySeq = new Map();
    for (const l of incoming) hist.bySeq.set(l.seq, l);
    hist.first = Number.isInteger(next.historyFirst) ? next.historyFirst : (incoming[0]?.seq ?? 0);
  }
  const moreHistory = () => hist.bySeq.size > 0 && histMin() > hist.first;
  function loadEarlier() {
    if (hist.asking || !socket || !view || !moreHistory()) return;
    hist.asking = true;
    try {socket.send(JSON.stringify({type: "history", before: histMin(), limit: HISTORY_PAGE}));} catch {hist.asking = false; return;}
    draw();
  }
  function heardHistory(frame) {
    hist.asking = false;
    if (Array.isArray(frame.lines)) for (const l of frame.lines) if (Number.isInteger(l.seq) && !hist.bySeq.has(l.seq)) hist.bySeq.set(l.seq, l);
    if (Number.isInteger(frame.first)) hist.first = Math.min(hist.first, frame.first);
    /* Nothing older came back: this is the start, whatever `first` said. */
    if (Array.isArray(frame.lines) && !frame.lines.length) hist.first = histMin();
    draw();
  }
  /* THE HISTORY, newest first. A turn's line is a divider; the others carry the turn they happened in. */
  const lines = () => [...hist.bySeq.values()].sort((a, b) => b.seq - a.seq);
  /* A line's words, with each card it names (`cards`, in order of appearance) a button: the card shown large on hover and on focus
     (`data-peek-name`, namePeek), and read on a press (board-inspect, by name: the card it named may no longer be on the table). */
  const wordAt = (text, name, from) => {
    for (let i = text.indexOf(name, from); i >= 0; i = text.indexOf(name, i + 1)) {
      const before = text[i - 1], after = text[i + name.length];
      if ((!before || !/\w/.test(before) || !/\w/.test(name[0])) && (!after || !/\w/.test(after) || !/\w/.test(name[name.length - 1]))) return i;
    }
    return -1;
  };
  /* A run of reveals is one line with its count; the cards are one press away (ROB-736, B14: twenty-five lines for Goblin
     Recruiter). Which lines are open is kept here, so a redraw leaves them as they were. */
  const revealOpen = new Set();
  function lineHtml(l) {
    const all = String(l.text ?? ""), head = l.revealed > 1 ? / cards: /.exec(all) : null;
    if (!head) return namesHtml(l, all);
    const open = revealOpen.has(l.seq), cut = head.index + head[0].length - 2;
    return `${e(all.slice(0, cut))} <button type="button" class="cm-history-more-cards" data-action="board-history-cards" data-seq="${l.seq}" aria-expanded="${open}" aria-label="${open ? "Hide" : "Show"} the ${l.revealed} cards"><span aria-hidden="true">${open ? "▾" : "▸"}</span></button>${open ? ` ${namesHtml(l, all.slice(cut + 2))}` : ""}`;
  }
  function namesHtml(l, text) {
    let out = "", at = 0;
    for (const c of Array.isArray(l.cards) ? l.cards : []) {
      if (!c || !c.name) continue;
      const i = wordAt(text, c.name, at);
      if (i < 0) continue;
      out += `${e(text.slice(at, i))}<button type="button" class="cm-card-ref" data-peek-name="${e(c.name)}" data-action="board-inspect" data-kind="named" data-ref="${e(c.name)}" aria-label="Read ${e(c.name)}">${e(c.name)}</button>`;
      at = i + c.name.length;
    }
    return out + e(text.slice(at));
  }
  /* Who did it, at a glance: the actor's seat color on the line's edge. */
  const actorStyle = (l) => (Number.isInteger(l.actor) && players()[l.actor] ? ` style="--seat:${seatColor(l.actor)}" data-actor="${l.actor}"` : "");
  const historyRow = (l) => l.mark === "turn" ? `<li class="is-turn"${actorStyle(l)}>${e(l.text)}</li>` : `<li${l.mark === "end" ? ' class="is-end"' : l.mark === "quiet" ? ' class="is-quiet"' : ""}${actorStyle(l)}><span>${lineHtml(l)}</span><span class="cm-history-turn">${l.turn ? `T${l.turn}` : "Start"}</span></li>`;
  const matches = (l) => !historyFilter || l.text.toLowerCase().includes(historyFilter.toLowerCase());
  /* The end of the list is the game's oldest line held: the way to older ones, or that this is the start. */
  const earlierRow = () => (moreHistory()
    ? `<li class="cm-history-more"><button type="button" class="v-button compact" data-action="board-history-earlier"${hist.asking ? " disabled" : ""}>${hist.asking ? "Loading…" : "Load earlier"}</button></li>`
    : hist.bySeq.size ? `<li class="cm-history-more cm-muted"${historyFilter ? " hidden" : ""}>The start of the game</li>` : "");
  function historyList(where = "menu") {
    return `<input type="search" class="cm-history-filter" data-board-history-filter placeholder="Search & filter by card or player…" aria-label="Filter the history" value="${e(historyFilter)}">
      <ol class="cm-history-list" data-keep-scroll="history-${where}">${lines().map((l) => historyRow(l).replace("<li", `<li${matches(l) ? "" : " hidden"}`)).join("") || `<li class="cm-muted">Nothing has happened yet.</li>`}${earlierRow()}</ol>`;
  }
  function historyMenu() {
    return `<div class="cm-board-menu cm-board-history" role="dialog" aria-label="History" id="cm-board-history"><h3>History · newest first</h3>${historyList("menu")}</div>`;
  }
  /* The record is there once the game is over; what it holds is the table's call, and the button says which. */
  const recordButton = () => view && view.status === "finished" ? b(table && table.playtest ? "Download the full record" : "Download your record", "board-record", {}, false, {cls: "compact"}) : "";
  /* THE HISTORY BOX, one and the same in Focus's mat and 3D's drawer (Rob, 2026-12-23: "This history box should have the same
     interaction and functionality as the history box in 3D (should be identical)"): every line held, newest first, turn dividers
     and all, scrolling back to the game's first and asking for older ones at its end (ROB-332). No heading and no clock: the lines
     start in the box's top left corner, the same padding all around, and AA in the corner opens the text size (historyText).
     `where` keeps each box's own scroll place. */
  const historySize = (where) => `<div class="cm-history-size"><button type="button" class="cm-history-aa" data-action="board-history-size" data-history-where="${where}" aria-expanded="${historyTextOpen === where}" aria-controls="cm-history-size-pop" aria-label="History text size" title="Text size"><span class="cm-history-a-small" aria-hidden="true">A</span><span aria-hidden="true">A</span></button></div>`;
  /* The slider itself, over the board beside the AA that opened it (placeHistorySize): the small A at the slider's least size, the
     large at its most. */
  const historySizePop = () => historyTextOpen ? `<label class="cm-history-size-pop" id="cm-history-size-pop"><span class="cm-history-a-small" aria-hidden="true">A</span><input type="range" min="${HISTORY_TEXT[0]}" max="${HISTORY_TEXT[1]}" step="1" value="${historyText()}" data-history-text aria-label="History text size" aria-valuetext="${historyText()}px"><span class="cm-history-a-big" aria-hidden="true">A</span></label>` : '';
  /* Placed now, and again on the next frame and as anything scrolls: a redraw puts the drawers' scroll places back after it paints,
     moving AA under a slider placed a moment before. */
  function placeHistorySize() {
    placeHistorySizeNow();
    if (historyTextOpen) requestAnimationFrame(placeHistorySizeNow);
  }
  document.addEventListener('scroll', () => {if (historyTextOpen) placeHistorySizeNow();}, true);
  function placeHistorySizeNow() {
    const pop = document.getElementById('cm-history-size-pop');
    if (!pop) return;
    const aa = document.querySelector(`.cm-history-aa[data-history-where="${historyTextOpen}"]`);
    if (!aa) {historyTextOpen = false; pop.remove(); return;}
    /* Justified under the box's bottom side, its width (Rob, 2026-12-23: "put the slider justified under the bottom side of the
       history box"); held inside the window where the box runs to its foot. */
    const box = (aa.closest('.cm-history-box') || aa).getBoundingClientRect();
    pop.style.left = `${Math.max(0, box.left)}px`;
    pop.style.width = `${Math.min(innerWidth, box.width)}px`;
    const h = pop.offsetHeight;
    pop.style.top = `${Math.max(0, Math.min(innerHeight - h, box.bottom + 4))}px`;
  }
  function historyBand(where = 'module') {
    return `<section class="cm-mat-zone cm-board-band cm-history-box" data-zone="history" data-whole aria-label="History">${historySize(where)}
      <ol class="cm-history-whole" data-keep-scroll="history-${where}">${lines().map(historyRow).join("") || `<li class="cm-muted">Nothing yet.</li>`}${earlierRow()}</ol></section>`;
  }
  /* THE CARDS A QUESTION OFFERS THAT THE TABLE DOES NOT SHOW (Rob, 2026-10-25: "When I'm presented with a card I can't see
     (e.g. a scry card), it should be on the stack and that should be the way to see it ... graveyard, multiple cards in
     either stack, cards in a player's graveyard or library"): a question other than priority whose options name cards
     outside every battlefield and your own hand -- a library being scried or searched, a graveyard, exile, another
     player's hand -- puts those cards in front of On the Stack, ◇, ahead of the spell or ability that asked, and the
     pile's shuffle browses them. A card the seat's view holds is read from it; one it does not (a library's) is the
     question's own words for it, its name, as a shown card is. */
  function whereIs(cardId) {
    for (const p of players()) for (const [zone, z] of Object.entries(p.zones)) if (z.cards.some((c) => c.cardId === cardId)) return {p, zone};
    return null;
  }
  const ZONE_WORD = {Graveyard: "graveyard", Exile: "exile", Library: "library", Hand: "hand", Command: "command zone"};
  function offeredCards() {
    const d = view?.decision;
    if (!d || d.kind === "priority" || !Array.isArray(d.options)) return [];
    const out = new Map();
    for (const o of d.options) {
      if (o.cardId === undefined || out.has(o.cardId)) continue;
      const at = whereIs(o.cardId);
      if (at && (at.zone === "Battlefield" || (at.zone === "Hand" && isYou(at.p.playerId)))) continue;
      const c = at && findCard(o.cardId), name = c ? (c.faceDown ? "" : c.name || "") : String(o.label || "").replace(/ \([^)]*\)$/, "");
      const whose = at ? (isYou(at.p.playerId) ? "Your" : `${at.p.name}'s`) : "Your";
      out.set(o.cardId, {cardId: o.cardId, name, where: at ? `${whose} ${ZONE_WORD[at.zone] || at.zone.toLowerCase()}` : "Hidden"});
    }
    return [...out.values()];
  }
  /* On the Stack's pile: the offered cards first, then the stack, newest first. A new question puts its first card in front. */
  function stackEntries() {
    const offered = offeredCards(), d = view?.decision;
    if (offered.length && stackFor !== d.id) {stackFor = d.id; stackSelected = null;}
    if (!offered.length) stackFor = null;
    return [...offered.map((c) => ({key: `c:${c.cardId}`, cardId:c.cardId, name: c.name, who: c.where, choice: true, inspect: {kind: "card", ref: String(c.cardId)}})),
      ...[...view.state.stack].reverse().map((x) => ({key: String(x.stackId), cardId:x.cardId, name: x.name, who: nameOf(x.playerId), choice: false, aimed: x.aimed, aimedModes: x.aimedModes, inspect: {kind: "stack", ref: String(x.stackId)}}))];
  }
  /* WHAT A SPELL OR ABILITY IS AIMED AT (ROB-327; Rob, 2026-10-29: "The target of an instant or spell is not seen during resolution
     (e.g. I might counter it if it's targeting me, but I can't tell) or in the history. It should be."): source ⤳ target, read from the
     entry's `aimed` (docs/ui-lane/history-and-targets-contract.md). A player is named in their seat's color; a card by its name, which
     shows the card on hover and focus (`data-peek-name`) and, where the card is on the table or the stack, is a button that reads it;
     a target that has left is "✕ gone", never a name; a face-down one says so. */
  const inspectRef = (a) => {
    if (a.zone === "stack") {const s = view.state.stack.find((x) => x.cardId === a.id); return s ? {kind: "stack", ref: s.stackId} : null;}
    return findCard(a.id) ? {kind: "card", ref: a.id} : null;
  };
  function aimChip(a, live = false) {
    if (a.gone) return `<span class="cm-aim is-gone" title="This target has left"><i aria-hidden="true">✕</i> gone<span class="cm-sr-only"> (the target has left)</span></span>`;
    if (a.kind === "player") return `<span class="cm-aim is-player" style="--seat:${seatColor(a.id)}">${e(nameOf(a.id))}</span>`;
    if (!a.name) return `<span class="cm-aim is-hidden">face-down</span>`;
    if (a.kind === "ability") return `<span class="cm-aim is-ability">${e(a.name)}</span>`;
    const look = live ? inspectRef(a) : null;
    return look
      ? `<button type="button" class="cm-aim is-card" data-peek-name="${e(a.name)}" data-action="board-inspect" data-kind="${look.kind}" data-ref="${look.ref}" aria-label="Read ${e(a.name)}">${e(a.name)}</button>`
      : `<span class="cm-aim is-card" data-peek-name="${e(a.name)}">${e(a.name)}</span>`;
  }
  const aimsHtml = (aimed, live = false) => (aimed?.length ? `<span class="cm-aims"><i aria-hidden="true">⤳</i><span class="cm-sr-only"> targeting </span>${aimed.map((a) => aimChip(a, live)).join("")}</span>` : "");
  /* Under the pile: what the card shown is aimed at; a modal one, each chosen mode's words and its targets. */
  const aimCaption = (x) => (x.aimedModes?.length
    ? `<p class="cm-stack-aims">${x.aimedModes.map((m) => `<span class="cm-aim-mode"><em>${e(m.text)}</em> ${aimsHtml(m.aimed, true)}</span>`).join("")}</p>`
    : x.aimed?.length ? `<p class="cm-stack-aims">${aimsHtml(x.aimed, true)}</p>` : "");
  /* The stack, newest first; a run of the same thing in a row (a thousand Intruder Alarm triggers) is one line, ×N. */
  function stack({module = false} = {}) {
    const items = view.state.stack;
    if (!items.length && !module) return "";
    if (module) {
      const ordered = stackEntries(), offered = ordered.filter((x) => x.choice).length;
      if (!ordered.length) return "";
      const selectedIndex = Math.max(0, ordered.findIndex((x) => x.key === stackSelected));
      const shown = ordered[selectedIndex], shownUndo=!ordered[selectedIndex].choice?undoOffer(ordered[selectedIndex].cardId):null, visible = CrankStage.carousel(ordered.length, selectedIndex, 5);
      const say = (x) => x.name || (x.choice ? "A card you cannot see" : "A face-down spell");
      return `<section class="cm-board-stack cm-module-stack" aria-label="The stack"><p class="cm-stack-order-note">${offered ? `◇ ${offered} to choose · ` : ""}${ordered.length > offered ? "#1 resolves next · " : ""}click the pile to browse</p>${shown.name ? b("Inspect card", "board-inspect", shown.inspect, false, {cls:"compact"}) : ""}<div class="cm-stack-browser"><ol class="cm-stack-list">${ordered.map((x, i) => `<li><button type="button" class="cm-stack-summary${x.choice ? " is-choice" : ""}" data-action="board-stack-select" data-stack-id="${e(x.key)}" aria-pressed="${i === selectedIndex}"><b class="cm-stack-position"${x.choice ? ' aria-label="To choose"' : ""}>${x.choice ? "◇" : `#${i + 1 - offered}`}</b><strong>${e(say(x))}</strong>${x.aimed?.length ? `<em class="cm-stack-aim-row">${aimsHtml(x.aimed)}</em>` : ""}<span>${e(x.who)}</span></button></li>`).join("")}</ol><div class="cm-stack-image"><button type="button" class="cm-stack-pile" data-action="board-stack-cycle" aria-label="${e(say(shown))}, ${shown.choice ? `card ${selectedIndex + 1} of ${offered} to choose from` : `stack position ${selectedIndex + 1 - offered} of ${ordered.length - offered}`}; show next card" style="--pile-depth:${visible.length - 1}">${visible.map((index, depth) => {const x = ordered[index]; return `<span class="cm-bcard cm-stack-card${x.name ? "" : " is-back"}${x.choice ? " is-choice" : ""}" data-stack-depth="${depth}" style="--depth:${depth};z-index:${visible.length - depth}" aria-hidden="true">${x.name ? `<span class="cm-bcard-name">${e(x.name)}</span><img src="${e(pictureOf(x.name))}" alt="" draggable="false" referrerpolicy="no-referrer">` : ""}</span>`;}).join("")}</button>${shownUndo?undoButton(shownUndo):''}${aimCaption(shown)}</div></div></section>`;
    }
    const rows = [];
    for (const s of [...items].reverse()) {
      const last = rows[rows.length - 1];
      if (last && s.name && last.s.name === s.name && last.s.playerId === s.playerId && last.s.kind === s.kind && JSON.stringify(last.s.aimed ?? []) === JSON.stringify(s.aimed ?? [])) last.n += 1; else rows.push({s, n: 1});
    }
    /* THE SPELL IS SEEN WHILE IT RESOLVES (Rob, 2026-10-11: "I can't even see the card now ... they should appear on the
       battlefield while being resolved"): the top of the stack drawn as its card, above the list; a face-down spell is a
       back (CR 708.5). And each entry with a name shows its card at the hover's size beside the box, under the pointer,
       on a focus or a tap (Rob: "hover over the card name in the On the Stack screen to see the pop-up size image"). */
    const top = items[items.length - 1];
    const topCard = top.name ? `<div class="cm-stack-top"><span class="cm-bcard cm-stack-card" role="img" aria-label="${e(top.name)}, on the stack"><span class="cm-bcard-name">${e(top.name)}</span><img src="${e(pictureOf(top.name))}" alt="" loading="lazy" referrerpolicy="no-referrer"></span></div>`
      : `<div class="cm-stack-top"><span class="cm-bcard is-back cm-stack-card" role="img" aria-label="A face-down spell, on the stack"></span></div>`;
    const topWithUndo=topCard.replace('<div class="cm-stack-top">','<div class="cm-stack-top"><span class="cm-card-slot">').replace('</div>',`${undoOffer(top.cardId)?undoButton(undoOffer(top.cardId)):''}</span></div>`);
    return `<section class="cm-board-stack" aria-label="The stack"><h3>On the stack · ${items.length}</h3>${topWithUndo}<ol>${rows.map(({s, n}) => `<li${s.name ? ` class="cm-stack-entry" tabindex="0" data-stack-name="${e(s.name)}" aria-label="${e(s.name)}${n > 1 ? `, ${n} of them` : ""}, ${e(nameOf(s.playerId))}'s: show the card"` : ""}>${e(s.name || "A face-down spell")}${n > 1 ? ` <b>×${n.toLocaleString("en-US")}</b>` : ""} <span class="cm-muted">${e(nameOf(s.playerId))}</span>${aimsHtml(s.aimed)}</li>`).join("")}</ol></section>`;
  }
  /* PANEL ▸: the right panel of the handoff (Card · Tracker · History · Combat), sliding over the surface. */
  const PANEL_TABS = [["resources", "Turn Resources"], ["panel", "Panel"], ["history", "History"]];
  function panel() {
    if (!panelOpen) return "";
    const id = hover ?? selected, pick = id === null ? null : findCard(id);
    const tabs = `<div class="cm-panel-tabs" role="tablist" aria-label="Pane">${PANEL_TABS.map(([k, label]) => `<button type="button" role="tab" class="cm-panel-tab${panelTab === k ? " is-on" : ""}" data-action="board-panel-tab" data-view="${k}" aria-selected="${panelTab === k}">${label}</button>`).join("")}</div>`;
    const head = `<span class="cm-board-panelgrip">${grip("panelw", "The pane's width: drag, or use the arrow keys", panelWidth(), PANELW, "vertical")}</span><header>${tabs}${ib("✕", "board-panel", "Close the panel")}</header>`;
    if (panelTab === "resources") return `<aside class="cm-board-panel" aria-label="Turn Resources" data-tab="resources">${head}${turnResources()}</aside>`;
    if (panelTab === "history") return `<aside class="cm-board-panel" aria-label="History" data-tab="history">${head}<section class="cm-panel-history is-whole"><h3>History · newest first</h3>${historyList("panel")}</section></aside>`;
    return `<aside class="cm-board-panel" aria-label="Panel" data-tab="panel" style="--split:${Math.round(splitOf("panel") * 100)}%">${head}
      <section class="cm-panel-pick">${pick && pick.name ? `<div class="cm-panel-card">${card(pick, {where: "pick", action: "board-zoom-open"})}<div class="cm-board-options">${withManaRow(optionsFor(pick.cardId), (o) => `<button type="button" class="v-button compact primary" data-action="board-option" data-index="${o.index}"${sending ? " disabled" : ""}>${sayHtml(o)}</button>`)}</div></div>` : `<p class="cm-muted">Click a card on the board or in your hand to keep it here.</p>`}</section>
      ${splitBar("panel")}${stack()}
      <section class="cm-panel-history"><h3>History · newest first</h3>${historyList("panel")}</section></aside>`;
  }

  /* THE DECISION, IN WHATEVER MODE IT COMES, over the surface where the prompt is (the handoff: "decisions sit
     with the prompt they answer"). A one-of answers on the tap; a many-of or an order collects, then Confirm;
     damage is shared out by number. The rules on each (how many, which may not repeat) are the room's; the board
     only keeps Confirm off until they can be met, and the room says no if they are not. */
  const VERB = {"play-land": "Play", cast: "Cast", "activate-mana": "Tap for mana:"};
  /* An ability is its card's name and what it does (the room's `ability`; ROB-734). */
  const verbFor = (o) => (o.act === "activate" && o.ability && !String(o.detail || "").includes(o.ability) ? `${o.label}: ${o.ability}` : `${VERB[o.act] || ""} ${o.label}`.trim());
  /* The room's `detail` says which way an offer is -- what it is aimed at, what pays its cost, which mana -- where one
     card can be used more than one way (game/room/room.mjs offerDetails). */
  /* A take-back's words are what it gives back, set apart from the name (ROB-736, B15: "Undo Mountain the play and its mana back"). */
  const sayFor = (o) => (o.detail ? `${verbFor(o)}${["undo-play", "undo-land", "undo-mana"].includes(o.act) ? " ·" : ""} ${o.detail}` : verbFor(o));
  /* A sentence's one end mark: words that already end with one ("pay 2 life?", a label ending "shuffle.") get no second (ROB-736, B15). */
  const sentence = (text) => (/[.?!\u2026]$/.test(String(text)) ? String(text) : `${text}.`);
  /* As HTML, an offer that helps an opponent or is aimed against your own marked where it says so (Rob, 2026-10-12: "some
     indicator ... distinguishing it from spells that are negative"; game/room/room.mjs, `leaning`). */
  const sayHtml = (o) => (o.lean ? e(sayFor(o)).replace(e(o.lean), `<span class="cm-lean${o.lean.startsWith("helps") ? " is-helps" : " is-against"}">⚠ ${e(o.lean)}</span>`) : e(sayFor(o)));
  /* A MANA ABILITY IS ITS SYMBOLS (Rob, 2026-10-25: "On Lands or mana taps ... we should show a button for each of the mana
     options as their mana symbol(s) ... 4 mana symbol buttons in a single row under the image"): where the room's offer is a
     mana ability whose way is mana alone ({W}, {G}{G}), it is one small button of those symbols, all of a card's in one row;
     its whole sentence ("Tap for mana: Command Tower {W}") its accessible name and tooltip. Any other offer is as it was. */
  const manaOf = (o) => (o.act === "activate-mana" && /^(\{[^}]+\}\s*)+$/.test(String(o.detail || "").trim()) ? o.detail.trim() : null);
  const manaTap = (o, pressed) => `<button type="button" class="v-button compact cm-mana-tap${picked.includes(o.index) ? " is-picked" : ""}" data-action="board-option" data-index="${o.index}" aria-label="${e(`${verbFor(o)}, ${manaWords(manaOf(o))}`)}" title="${e(`${verbFor(o)}, ${manaWords(manaOf(o))}`)}"${pressed ? ` aria-pressed="${picked.includes(o.index)}"` : ""}${sending ? " disabled" : ""}>${C.mana(manaOf(o))}</button>`;
  function withManaRow(opts, one, pressed = false) {
    const taps = likelyFirst(opts.filter(manaOf), manaOf);
    if (!taps.length) return opts.map(one).join("");
    const row = `<div class="cm-mana-row" role="group" aria-label="${e(`Tap ${taps[0].label} for mana`)}">${taps.map((o) => manaTap(o, pressed)).join("")}</div>`;
    let placed = false;
    return opts.map((o) => (manaOf(o) ? (placed ? "" : ((placed = true), row)) : one(o))).join("");
  }
  /* THE SELECTED ATTACKER'S BLOCKERS (ROB-544; Rob, 2026-11-24: "click the attacker object and then click one of my [creatures]
     ... Once I've clicked the card, it's assigned"): one press on a tile assigns it, a second takes it off; there is no
     per-attacker Confirm or Don't block, and nothing moves on by itself (several creatures may block one attacker). A tile
     already blocking another attacker says which, and a press moves it here when a creature may block only one. */
  /* WHAT THIS BLOCK WOULD DO, on each creature that could make it (B10: no "would die" warning on the block panel at all).
     From the room's own `hints` on the option (game/room/combat-hints.mjs); nothing where it cannot know. */
  function blockOutlook(o) {
    const h=o.hints;
    if(!h || h.unknown)return "";
    const [glyph,cls,said]=h.kills&&h.dies ? ["⇄","is-trade","Both die"] : h.dies ? ["☠","is-die","Your creature dies"] : h.kills ? ["✓","is-safe","Kills the attacker and survives"] : ["⛨","is-safe","Neither dies"];
    const over=h.through>0 ? `${h.through} tramples over` : "";
    return `<span class="cm-block-outlook"><span class="cm-risk ${cls}" data-outlook="${cls.slice(3)}" title="${said} (${OUTLOOK_LIMIT})"><span aria-hidden="true">${glyph}</span><span class="cm-sr-only"> ${said};</span></span>${over?`<span class="cm-risk is-weak" data-outlook="trample" title="${over}"><span aria-hidden="true">⤳${h.through}</span><span class="cm-sr-only"> ${over};</span></span>`:""}</span>`;
  }
  function blockDraft() {
    const d=view.decision,attacks=ownBlockAttacks(),a=attacks.find(a=>a.attacker===blockAttacker) || attacks[0];
    if(!a)return '<p>No attacks at your seat.</p>';
    const c=combatCard(a.attacker),options=d.options.filter(o=>o.attackerId===a.attacker && d.legalBlocks.some(b=>b.blocker===o.cardId && b.attackers.includes(o.attackerId)));
    const issues=attackerIssues(a.attacker),restrictions=d.blockReasons?.find(x=>x.attackerId===a.attacker)?.reasons || [];
    const result=blockResult?.key===blockKey()?blockResult:null,globalReasons=result && !result.ok ? result.reasons : [];
    const facts=[c?.power!=null?`${c.power}/${c.toughness}`:'',a.planeswalker!==undefined?`Attacking ${combatName(combatCard(a.planeswalker))}`:'Attacking you',...(c?.keywords || [])].filter(Boolean).join(' · ');
    const elsewhere=o=>picked.map(i=>d.options.find(x=>x.index===i)).find(x=>x && x.cardId===o.cardId && x.attackerId!==a.attacker);
    return `<div class="cm-block-draft" data-wf="W08" data-active-attacker="${a.attacker}"><h2>Block ${e(combatName(c))}</h2><div class="cm-block-attacker"><p>${e(facts)}</p></div>
      <div class="cm-block-tiles" data-block-key="${e(`${blockEpoch}:attacker:${a.attacker}`)}" role="group" aria-label="${e(`Your creatures that can block ${combatName(c)}`)}">${options.map(o=>{const b=combatCard(o.cardId),other=elsewhere(o);return `<button type="button" class="cm-block-tile" data-action="board-block-pair" data-index="${o.index}" data-block-object="${o.cardId}" data-combat-light="${o.cardId}" data-peek-card="${o.cardId}" aria-pressed="${picked.includes(o.index)}"${other?` aria-description="${e(`Now blocking ${combatName(combatCard(other.attackerId))}`)}"`:''}${sending?' disabled':''}>${combatThumb(o.cardId,'Candidate')}<span>${e(combatName(b))}</span><b>${b?.power!=null?`${e(b.power)}/${e(b.toughness)}${assignsMark(b)}`:''}</b>${kwChips(b)}${blockOutlook(o)}${other?`<small class="cm-block-elsewhere">⛨ ${e(combatName(combatCard(other.attackerId)))}${twinMark(other.attackerId)?' '+e(twinMark(other.attackerId)):''}</small>`:''}</button>`;}).join('') || '<p>No creature of yours can block it.</p>'}</div>
      ${restrictions.length?`<p class="cm-block-restrictions">${restrictions.map(e).join(' · ')}</p>`:''}<div class="cm-block-status" role="status">${issues.map(r=>`<p>${e(r)}</p>`).join('')}${globalReasons.length?`<div class="cm-block-global"><strong>Draft check</strong>${globalReasons.map(r=>`<p>${e(r)}</p>`).join('')}</div>`:''}</div>
      ${result && !result.open ? b('Check again','board-block-retry',{},false,{cls:'compact',disabled:sending}) : ''}</div>`;
  }
  /* Review uses only the current seat's offered words. No target, payment or outcome is inferred. The outlined option is
     the selection on screen (Rob, 2026-10-25: "The outline around the selection indicates the selection. We don't need to
     restate it"), so the words are a screen reader's alone. */
  function selectionSummary(d) {
    const choices = picked.map(i => d.options.find(o => o.index === i)).filter(Boolean);
    return `<span class="cm-action-summary cm-sr-only" aria-live="polite">Selected: ${choices.map(o => e(d.kind === "priority" ? sayFor(o) : o.label)).join("; ")}</span>`;
  }
  const actionLabel = o => ({"play-land":"⤓ Play Card",cast:"✦ Cast Spell",activate:"⚡ Activate","activate-mana":"Tap for mana","undo-mana":"Untap","undo-play":"Undo","undo-land":"Return to hand","turn-face-up":"Turn face up"}[o?.act] || o?.effect || "Confirm");
  const targetChoice = d => /^(?:choose|trigger)-targets?:/.test(String(d.id)) || d.options.some(o=>o.target || o.targetGroups?.some(g=>g.targets.length));
  const visibleSpell = id => {const c=view.state.stack.find(c=>c.cardId===id && c.name && !c.faceDown && c.kind==="spell");return c ? {...c,types:c.types || [],keywords:c.keywords || [],counters:c.counters || {},controller:c.playerId,power:c.power ?? null,toughness:c.toughness ?? null} : null;};
  const namedFace = c => c?.faceDown ? {...c,name:null} : c;
  const sourceFor = (d,o) => {const id=d.sourceId ?? (d.kind === "priority" ? o?.cardId : null);return namedFace(findCard(id)) || visibleSpell(id);};
  /* An offer that asks nothing more of the player: a land (it is not aimed at anything), or one whose only "target" is its own card
     (Rob, 2026-10-27: "I don't need to target myself ... It's implied"). Its one press is the whole decision. */
  const selfOnly = o => o.act === "play-land" || choiceTargets(o).every(g=>g.targets.every(t=>t.id === o.cardId));
  const choiceTargets = o => o?.targetGroups?.filter(g=>g.targets.length) || (o?.affected !== undefined || o?.target ? [{index:0,effect:o.effect,targets:[{kind:o.target?.kind || "object",id:o.affected ?? o.target?.id ?? o.cardId,controllerId:o.controllerId,effect:o.effect}]}] : []);
  const abilityTarget = t => t.kind === "ability" ? view.state.stack.find(s=>s.stackId===t.id && ["ability","trigger"].includes(s.kind)) : null;
  const targetController = t => t.controllerId ?? abilityTarget(t)?.playerId;
  const targetCard = t => t.kind === "player" ? null : t.kind === "ability" ? namedFace(findCard(abilityTarget(t)?.cardId)) : namedFace(findCard(t.affected ?? t.id)) || visibleSpell(t.affected ?? t.id);
  const targetName = t => t.kind === "player" ? nameOf(t.controllerId ?? t.id) : t.kind === "ability" ? (abilityTarget(t)?.name && !abilityTarget(t).faceDown ? `${abilityTarget(t).name} ability` : "ability") : targetCard(t)?.name || "face-down creature";
  const controllerName = id => isYou(id) ? "You" : players().find(p=>p.playerId === id)?.name || "Unknown controller";
  const possessive = (t,source) => t.kind === "player" ? targetName(t) : `${t.kind!=="ability" && (t.affected ?? t.id) === source?.cardId ? "this" : targetController(t) === view.seat ? "your" : controllerName(targetController(t)) + "'s"} ${targetName(t)}`;
  let targetPage = 0, targetReviewing = false;
  const reviewReady = d => picked.length && (d.kind === "priority" || targetReviewing);
  const targetCycles = new Map();
  function targetHeading(d,o) {
    const groups=choiceTargets(o),source=sourceFor(d,o),one=groups.length===1 && groups[0].targets.length===1,verb=groups[0]?.effect || o?.effect;
    const targets=groups.flatMap(g=>g.targets),owners=new Set(targets.map(t=>targetController(t)).filter(id=>id!==undefined));
    const common=["Artifact","Creature","Land","Enchantment","Planeswalker","Battle"].find(type=>targets.length && targets.every(t=>targetCard(t)?.types?.includes(type)));
    const noun=common ? common.toLowerCase()+"s" : "targets";
    const title=one && groups[0].targets[0].kind==="ability" && (!abilityTarget(groups[0].targets[0])?.name || abilityTarget(groups[0].targets[0]).faceDown) ? d.title
      : one && verb ? `${verb} ${possessive(groups[0].targets[0],source)}?`
      : groups.length && groups.every(g=>g.effect===verb) && verb ? `${verb} ${targets.length} ${noun}${owners.size ? ` of ${owners.size} player${owners.size===1?'':'s'}` : ''}?`
      : groups.length && groups.every(g=>g.effect) ? `${groups.map(g=>`${g.effect} ${g.targets.length}`).join(", ")}?` : d.title;
    return `<h2 data-wf="T04">${e(title)}</h2>`;
  }
  function targetReview(d,o) {
    const groups=choiceTargets(o), source=sourceFor(d,o);
    if(!groups.length)return "";
    if(groups.length === 1 && groups[0].targets.length === 1) {
      const t=groups[0].targets[0],c=targetCard(t),verb=groups[0].effect || o.effect;
      return `<div class="cm-target-one" data-wf="W01"><div class="cm-target-link">${source ? `<span data-wf="desk-target-1-M01" data-peek-card="${source.cardId}">${card(source,{where:"pick",action:"board-zoom-open"})}</span>` : ""}
        <span class="cm-target-arrow"><b data-wf="T02">${e(verb || "Target")}</b><span aria-hidden="true">→</span><small data-wf="T03">${e(controllerName(targetController(t)))}</small></span>
        ${c ? `<span data-wf="desk-target-1-M02" data-peek-card="${c.cardId}">${card(c,{where:"pick",action:"board-zoom-open"})}</span>` : `<span>${e(targetName(t))}</span>`}</div>
        ${c ? `<div class="cm-target-affected" data-wf="desk-target-1-M03">${card(c,{where:"pick",action:"board-zoom-open"})}</div>` : ""}
        </div>`;
    }
    const page=Math.min(targetPage,Math.floor((groups.length-1)/3)), shown=groups.slice(page*3,page*3+3);
    const total=groups.reduce((n,g)=>n+g.targets.length,0), owners=new Set(groups.flatMap(g=>g.targets.map(t=>t.controllerId)));
    return `<div class="cm-target-many has-${shown.length}" data-wf="${shown.length === 3 ? "W03" : "W02"}">
      ${source ? `<div class="cm-target-source">${card(source,{where:"pick",action:"board-zoom-open"})}</div>` : ""}
      <div class="cm-target-quadrants">${shown.map((g,i)=>{
        const key=`${d.id}:${o.index}:${g.index}`,n=targetCycles.get(key)||0,t=g.targets[n%g.targets.length],c=targetCard(t);
        return `<section class="cm-target-quadrant" data-wf="W04"><h3>${e(g.effect || "Target")}</h3><span class="cm-target-effect-arrow" aria-hidden="true">${shown.length===3 ? ["↖","↗","↓"][i] : "→"}</span><button type="button" class="cm-target-stack" data-action="board-target-cycle" data-cycle="${e(key)}" data-count="${g.targets.length}" aria-label="Cycle targets: ${e(targetName(t))}">
          ${Array.from({length:Math.min(4,g.targets.length)},(_,j)=>`<i class="cm-target-layer" style="--layer:${j}" aria-hidden="true"></i>`).join("")}${c?.name ? `<img src="${e(pictureOf(c.name, c))}" alt="${e(c.name)}" data-peek-card="${c.cardId}">` : `<span>${e(targetName(t))}</span>`}<b>×${g.targets.length}</b></button><p>${e(controllerName(targetController(t)))} · ${n%g.targets.length+1} of ${g.targets.length}</p></section>`;
      }).join("")}</div>${groups.length>3 ? `<nav class="cm-target-pager">${b("Previous","board-target-page",{by:"-1"},false,{disabled:page===0})}<span>${page+1} of ${Math.ceil(groups.length/3)}</span>${b("Next","board-target-page",{by:"1"},false,{disabled:(page+1)*3>=groups.length})}</nav>` : ""}</div>`;
  }
  function decisionPick(d,o) {
    const c=sourceFor(d,o);
    /* The same card is never shown twice in Actions (Rob, 2026-10-28): when the desk already shows it large, its small tile is left out. */
    if (c && deskInspection() && String(inspection.id) === String(c.cardId) && !(reviewReady(d) && targetChoice(d))) return "";
    return c ? `<div class="cm-pick">${card(c,{where:"pick",action:"board-zoom-open"})}<div><strong>${e(c.name || "Face-down card")}</strong><small>${e(typeLineOf(c))}</small><span>${e(controllerName(c.controller))}</span></div></div>` : "";
  }
  function commitReview(d) {
    const o=d.options.find(o=>o.index===picked[0]);
    if (!o || !picked.length) return "";
    if(targetChoice(d) && d.kind!=="priority" && !targetReviewing) {
      return `<div class="cm-action-review" data-wf="W15-actions">${selectionSummary(d)}<div class="cm-decide-actions">${b("Next","board-target-next",{},false,{cls:"compact cm-text-action",disabled:sending || draftRevision!==view.revision}).replace('data-action="board-target-next"','data-wf="W15-next" data-forward="true" data-action="board-target-next"')}${b("Cancel","board-draft-cancel",{},false,{cls:"compact",disabled:sending})}</div></div>`;
    }
    const groups=choiceTargets(o), verb=groups[0]?.effect || o.effect;
    const decline=d.options.find(x=>x.decline===true), targeting=targetChoice(d), label=targeting && groups.length===1 && verb ? verb : actionLabel(o);
    return `<div class="cm-action-review">${selectionSummary(d)}${targetReview(d,o)}${verb ? `<p class="cm-consequence">If it resolves: ${e(verb.toLowerCase())}${groups.length ? ` ${groups.reduce((n,g)=>n+g.targets.length,0)} target${groups.reduce((n,g)=>n+g.targets.length,0)===1?'':'s'}` : ''}.</p>` : ""}<div class="cm-decide-actions" data-wf="W01-actions">${b(label,"board-confirm",{},true,{disabled:sending || draftRevision !== view.revision}).replace('data-action="board-confirm"','data-wf="C02" data-action="board-confirm"')}${b(targeting ? "Change target" : "Back","board-reset",{},false,{disabled:sending}).replace('data-action="board-reset"','data-wf="C03" data-action="board-reset"')}${decline && (d.optional || decline.optional) ? b(`Don't ${(verb || "continue").toLowerCase()}`,"board-decline",{index:String(decline.index)},false,{disabled:sending}).replace('data-action="board-decline"','data-wf="C04" data-action="board-decline"') : b("Cancel","board-draft-cancel",{},false,{disabled:sending})}</div></div>`;
  }
  /* THE SAME CARD, ONE STACK (Rob, 2026-10-25: "stack cards that are identical and have an x# on them to say how many. I can
     then click that stack to select one. If I can select more than one, I should have a small numeric tick up/down value to
     choose how many in that stack I'm selecting (doesn't apply to no-stack cards)."). In a question that asks for one or many,
     options that say the same and stand for the same card are one button, ×N: the same words, and a card the board shows
     in the same state -- everything the room tells of it but its object number, so a tapped Goblin and an untapped one,
     or one with a counter, stay two. A card the board does not show (one in a library being searched) is its name. Which
     of identical cards is taken changes nothing, so a stack gives the first it has not given yet. */
  const sameKey = (o) => {
    /* `affected` (and a target's `id`) only repeat which card this is: left in, no two cards were ever the same card. */
    const {index, cardId, affected, decisionPath, ...words} = o; // Derived path metadata does not distinguish otherwise identical counted cards.
    if (affected !== undefined && affected !== cardId) words.affected = affected;
    if (words.target && words.target.id === cardId) words.target = {...words.target, id: undefined};
    let seen = null;
    if (cardId !== undefined) {const c = findCard(cardId); seen = c ? stateKey(c) : "unseen";}
    return JSON.stringify([words, seen]);
  };
  function sameStacks(d) {
    const stacks = new Map();
    for (const o of d.options) {const k = sameKey(o); if (stacks.has(k)) stacks.get(k).push(o); else stacks.set(k, [o]);}
    return [...stacks.values()];
  }
  /* WHAT AN ATTACK RISKS (Rob, 2026-10-25: "If they have a creature with power equal to or greater than the toughness of one of
     my attackers, that action button for that attacker should be red ... If the creature ... has power lower than ... all of
     the target opponent's creatures, it should have a yellow ... indication that it will not result in killing [one] on its
     own"). Read from the table as it stands, for each attack option: the defending player's untapped creatures that could
     block it (a flyer only by flying or reach), which of them could kill it (power at least its toughness left, or
     deathtouch; never an indestructible attacker), and whether it could kill any of them alone. A hint about the table, not
     a rule: the blocks are the defender's to choose, and a trick or first strike can change either answer. */
  const kw = (c, k) => (c.keywords || []).some((x) => String(x).toLowerCase() === k);
  /* THE OUTCOME, IN ONE MARK (ROB-545, the approved canvas plan docs/play-overhaul/combat-canvas/F3-attacker.md, Hints): clear
     when nothing untapped could block it, safe when no blocker could kill it, trade when one could and it would kill that one,
     dies when one could kill it and live; and weak when it kills no blocker alone. Once the engine puts `hints` on the options
     (ROB-362, F0b-attack-hints.md: couldBlock [{cardId, kills, dies}]) they are read instead, and the board's guess is skipped. */
  const OUTLOOK_RANK = {clear: 0, safe: 1, trade: 2, dies: 3};
  function attackOutlook(o) {
    if (o?.defenderId === undefined || !String(view.decision?.id || "").startsWith("declare-attackers:")) return null;
    let could;
    if (o.hints) {
      /* What the room cannot know (an attack trigger that changes its size, two blockers for menace) it marks `unknown`,
         and the board says nothing rather than something that may be false (B10). */
      if ((o.hints.couldBlock || []).some((h) => h.unknown)) return null;
      could = (o.hints.couldBlock || []).map((h) => ({c: findCard(h.cardId) || {cardId: h.cardId}, kills: !!h.kills, dies: !!h.dies}));
    } else {
      const a = findCard(o.cardId);
      if (!a || a.power == null || a.toughness == null) return null;
      const left = (c) => c.toughness - (c.damage || 0);
      could = controlledCards(o.defenderId).filter((c) => c.types.includes("Creature") && !c.tapped && c.power != null
        && (!kw(a, "flying") || kw(c, "flying") || kw(c, "reach")))
        .map((c) => ({c, kills: !kw(a, "indestructible") && c.power > 0 && (kw(c, "deathtouch") || c.power >= left(a)),
          dies: a.power > 0 && !kw(c, "indestructible") && (kw(a, "deathtouch") || a.power >= left(c))}));
    }
    const killers = could.filter((x) => x.kills);
    return {cardId: o.cardId, mark: !could.length ? "clear" : killers.some((x) => !x.dies) ? "dies" : killers.length ? "trade" : "safe",
      die: killers.map((x) => x.c), weak: could.length > 0 && !could.some((x) => x.dies)};
  }
  /* The mark's words for a reader and on hover, with the limit said every time: a hint about the table, not a rule. */
  const OUTLOOK_WORDS = {clear: ["✓", "is-safe", "Safe: nothing untapped can block it"], safe: ["✓", "is-safe", "Safe: no single blocker can kill it"],
    trade: ["⇄", "is-trade", "Could trade with"], dies: ["☠", "is-die", "Could die"]};
  const OUTLOOK_LIMIT = `as the ${W.field} stands; a trick, a trigger or a second blocker can change it`;
  const outlookWords = (out) => (out.of !== undefined ? `${attackName(out.of)}: ` : "") + OUTLOOK_WORDS[out.mark][2] + (out.die.length ? `: ${out.die.map((c) => `${combatName(c)}${c.power != null ? ` ${c.power}/${c.toughness}` : ""}`).join(", ")}` : "");
  /* The same words where a button's own name has to carry them (a name given by aria-label hides what is inside it). */
  const outlookSaid = (out) => (out ? `${outlookWords(out)}${out.weak ? "; kills no blocker alone" : ""}` : "");
  const outlookMark = (out, {weak = true} = {}) => {
    if (!out) return "";
    const [glyph, cls] = OUTLOOK_WORDS[out.mark], said = outlookWords(out);
    return `<span class="cm-risk ${cls}" data-outlook="${out.mark}" title="${e(said)} (${OUTLOOK_LIMIT})"><span aria-hidden="true">${glyph}</span><span class="cm-sr-only"> ${e(said)};</span></span>${weak && out.weak
      ? `<span class="cm-risk is-weak" data-outlook="weak" title="Kills no blocker alone (${OUTLOOK_LIMIT})"><span aria-hidden="true">⊘</span><span class="cm-sr-only"> kills no blocker alone;</span></span>` : ""}`;
  };
  /* An option that names a card the seat can read carries it for the hover (peek). */
  const peekOf = (o) => (o.cardId !== undefined && (findCard(o.cardId)?.name || shownCard(o.cardId)) ? ` data-peek-card="${o.cardId}"` : "");
  /* PROLIFERATE, BY PLAYER, WITH ALL MINE (ROB-702; Rob, 2026-12-26: "a fast select at the top for all my creatures, all mine ...
     as a button next to my name above all my cards in my section. So I can press that, and that just selects them all, and then I
     hit confirm"). Proliferate's choices (game/engine/script/effects/asking.mjs: one per permanent with a counter, `cardId`, and
     per player with one, `playerId`) are drawn in a section for each player -- yours first -- and yours has All mine beside your
     name: it picks every permanent of yours on offer, and pressed again with all of them picked, takes them back out. Your own
     player row is left for you to pick: it can hold poison, which proliferating would only add to. Each opponent's section has its
     own, All theirs (Rob, 2026-12-26, "yes" to a button per opponent): it picks every permanent of that player's on offer, and
     pressed again with all of them picked, takes them back out; that player's own row is left to pick by hand, as yours is. */
  const proliferating = (d) => /^proliferate:/.test(String(d?.id || "")) && d.mode === "many";
  const ownerOf = (o) => (o.playerId !== undefined ? o.playerId : findCard(o.cardId)?.controller);
  const mineToPick = (d) => d.options.filter((o) => o.cardId !== undefined && isYou(ownerOf(o))).map((o) => o.index);
  const theirsToPick = (d, id) => d.options.filter((o) => o.cardId !== undefined && !isYou(id) && String(ownerOf(o)) === String(id)).map((o) => o.index);
  function proliferateGroups(d, stacks, rows) {
    const by = new Map();
    for (const s of stacks) {const id = ownerOf(s[0]); if (!by.has(id)) by.set(id, []); by.get(id).push(s);}
    const order = [...by.keys()].sort((a, b) => (isYou(b) - isYou(a)) || (a ?? 99) - (b ?? 99));
    const mine = mineToPick(d), allPicked = mine.length > 0 && mine.every((i) => picked.includes(i));
    const allMine = mine.length ? `<button type="button" class="v-button compact cm-all-mine" data-action="board-all-mine" aria-pressed="${allPicked}" aria-label="All mine: ${allPicked ? "take back" : "select"} all ${mine.length} of your permanents"${sending ? " disabled" : ""}>All mine <b>×${mine.length}</b></button>` : "";
    const allTheirs = (id) => {
      const theirs = id === undefined ? [] : theirsToPick(d, id), all = theirs.length > 0 && theirs.every((i) => picked.includes(i));
      return theirs.length ? `<button type="button" class="v-button compact cm-all-mine cm-all-theirs" data-action="board-all-theirs" data-owner="${e(String(id))}" aria-pressed="${all}" aria-label="All theirs: ${all ? "take back" : "select"} all ${theirs.length} of ${e(controllerName(id))}'s permanents"${sending ? " disabled" : ""}>All theirs <b>×${theirs.length}</b></button>` : "";
    };
    return `<div class="cm-target-options cm-proliferate-options">${order.map((id) => `<section class="cm-target-controller${isYou(id) ? " is-mine" : ""}" data-owner="${e(String(id))}"><h3><span>${e(controllerName(id))}</span>${isYou(id) ? allMine : allTheirs(id)}</h3>${rows(by.get(id))}</section>`).join("")}</div>`;
  }
  /* COMBAT DAMAGE, FILLED IN AND YOURS TO CHANGE (ROB-734). How it is divided is always asked -- an attacker may put all 23 on one of
     two 1/1 blockers (CR 510.1c) -- but it opens on the division most players make: enough to kill each, in the order listed, and
     what is left on the last, which with trample is the player attacked. Nothing is sent until Confirm. */
  function lethalFirst(d) {
    let left = d.total;
    const out = d.options.map((o) => {const n = Math.min(left, Math.max(0, o.lethal ?? 0), o.max ?? left); left -= n; return n;});
    for (let i = out.length - 1; i >= 0 && left > 0; i -= 1) {const n = Math.min(left, (d.options[i].max ?? Infinity) - out[i]); out[i] += n; left -= n;}
    return out;
  }
  function decision() {
    const d = view.decision;
    if (!d || view.status === "finished" || d.kind === "draw") return "";
    if(flowPaused)return flowDecision(d);
    {const p=payNow(d);if(p)return payPanel(d,p);}
    if (/^mulligan:/.test(d.id) && d.options.some(o => o.label === 'Keep')) {
      return `<section class="cm-board-decision" id="cm-board-decision" data-choice-id="${e(d.id)}" data-match-id="${e(view.matchId)}"><h3>Your opening hand</h3><div class="cm-decide-actions">${d.options.map(o => b(o.label,'board-opening-hand',{index:String(o.index)},o.label==='Keep',{disabled:sending})).join('')}${b('Cancel','board-flow-cancel',{},false,{disabled:sending})}</div></section>`;
    }
    if(choiceFlow || (d.kind!=='priority' && ['one','boolean','index'].includes(d.mode) && d.options.length))return flowDecision(d);
    if(d.mode==='many' && d.min===d.options.length && d.max===d.options.length && !d.exclusiveBy && !picked.length)picked=d.options.map(o=>o.index);
    if(d.mode==='order' && d.options.length===1 && d.min===1 && !picked.length)picked=[d.options[0].index];
    if(String(d.id).startsWith('declare-attackers:'))return attackDecision(d);
    /* One name on rows that are not the same card: what sets each apart, beside it (ROB-734). */
    const rowsOf = d.mode === "many" || d.mode === "one" ? sameStacks(d).map((s) => s[0]) : [], twins = new Map();
    for (const o of rowsOf) if (o.cardId !== undefined && findCard(o.cardId)) twins.set(o.label, [...(twins.get(o.label) || []), o.cardId]);
    const besides = new Map([...twins.values()].filter((ids) => ids.length > 1).flatMap((ids) => [...twinWords(ids)]));
    const twinSmall = (o) => (besides.get(o.cardId) ? ` <small class="cm-row-state">${e(besides.get(o.cardId))}</small>` : "");
    const opt = (o, extra = "") => `<button type="button" class="v-button compact${picked.includes(o.index) ? " is-picked" : ""}" data-action="board-option" data-index="${o.index}"${peekOf(o)}${sending ? " disabled" : ""}${extra}>${e(targetChoice(d) && o.controllerId !== undefined && !o.decline ? (o.affected !== undefined ? namedFace(findCard(o.affected))?.name || "face-down creature" : o.target?.kind === "player" ? controllerName(o.controllerId) : o.label) : o.label)}${twinSmall(o)}<span class="cm-sr-only">${targetChoice(d) ? e(o.label) : ""}</span></button>`;
    /* One option as ever; a stack as one button, ×N, and -- where the question takes more than one -- how many of it. */
    const stackOpt = (s) => {
      if (s.length === 1) return opt(s[0], ` aria-pressed="${picked.includes(s[0].index)}"`);
      const ids = s.map((o) => o.index), k = ids.filter((i) => picked.includes(i)).length;
      const many = d.mode === "many" && d.max > 1, room = Math.min(s.length, d.max - (picked.length - k));
      return `<span class="cm-board-same"><button type="button" class="v-button compact${k ? " is-picked" : ""}" data-action="board-option-same" data-same="${ids.join(",")}" aria-pressed="${k > 0}"${peekOf(s[0])}${sending ? " disabled" : ""}>${e(s[0].label)} <span class="cm-board-same-n">×${s.length}</span>${twinSmall(s[0])}</button>${many
        ? `<input type="number" class="cm-board-same-count" min="0" max="${room}" step="1" value="${k}" data-board-same="${ids.join(",")}" aria-label="How many ${e(s[0].label)}"${sending ? " disabled" : ""}>` : ""}</span>`;
    };
    /* LANDS LAST, FOLDED (Rob, 2026-10-25: "When being given action options that target cards, if the rules allow lands
       (e.g. permanents), always show lands after every other option under a subheader, "lands" and by default have it
       collapsed."): in a question of targets that offers lands beside other things, the lands come after everything
       else, in a "Lands" group shut until opened -- open while a land is picked, and as the player left it for this
       question. Only targets: a cost's question (what to tap) is about lands and keeps them in view. */
    const targeting = targetChoice(d);
    const isLand = (s) => targeting && s.every((o) => o.cardId !== undefined && findCard(o.cardId)?.types?.includes("Land"));
    const landGroup = (stacks) => {
      const lands = stacks.filter(isLand), rest = stacks.filter((s) => !isLand(s));
      if (!lands.length || !rest.length) return stacks.map(stackOpt).join("");
      const open = landsOpen === d.id || lands.some((s) => s.some((o) => picked.includes(o.index)));
      return rest.map(stackOpt).join("") + `<details class="cm-board-lands-group" data-lands-for="${e(d.id)}"${open ? " open" : ""}><summary>Lands <span class="cm-board-lands-n">${lands.reduce((n, s) => n + s.length, 0)}</span></summary><div class="cm-board-lands-options">${lands.map(stackOpt).join("")}</div></details>`;
    };
    const grouped = stacks => {
      if(!targeting)return landGroup(stacks);
      if(stacks.some(ss=>choiceTargets(ss[0]).reduce((n,g)=>n+g.targets.length,0)>1))return `<div class="cm-target-options" data-wf="W15">${landGroup(stacks)}</div>`;
      const by=new Map();
      for(const stack of stacks.filter(ss=>!ss[0].decline)) {const id=stack[0].controllerId ?? stack[0].targetGroups?.[0]?.targets?.[0]?.controllerId; if(!by.has(id))by.set(id,[]);by.get(id).push(stack);}
      /* ROB-712: each player's name row folds their recipients away and back, as in the pop-up's lists (groupHead). A pick in a
         folded section stays picked. */
      return `<div class="cm-target-options" data-wf="W15">${[...by].sort(([a],[b])=>(isYou(a))-(isYou(b))).map(([id,ss])=>{const shut=isShut(d,id);
        return `<section class="cm-target-controller cm-target-group${shut?' is-shut':''}" data-owner="${e(String(id))}"><h3>${groupHead(id,ss.reduce((n,s)=>n+s.length,0),shut)}</h3>${shut?'':landGroup(ss)}</section>`;}).join("")}</div>`;
    };
    /* EVERY CARD LOOKED AT (ROB-707; Rob, 2026-12-27: Carth the Lion entered and he was not shown the top seven): a dig that
       can take only some of the cards it looks at says all of them (`looked`), and they are drawn above the choices, in the
       order looked at -- those that cannot be taken dimmed -- each one to read (Card zoom on a click). The choices stay
       the buttons under them. */
    const lookedRow = (q) => Array.isArray(q.looked) && q.looked.length
      ? `<div class="cm-board-shown cm-board-looked" role="group" aria-label="The cards you look at">${q.looked.map((l) => `<span class="cm-board-looked-card${l.offered ? " is-offered" : ""}" title="${e(l.label)}${l.offered ? "" : " (cannot be taken)"}">${card(shownCard(l.cardId), {where: "peek", action: "board-zoom-open"})}</span>`).join("")}</div>` : "";
    let body = "", foot = "";
    if (d.kind === "priority") {
      /* Pass is the strip's; this is what else you can do, one button per kind of thing, the same land four
         times over being one "Play Forest" (clicking a card in the hand selects that very one). */
      const seen = new Map();
      for (const o of d.options.filter(o => actionCard === null || o.cardId === actionCard || o.preparedFrom === actionCard)) {
        /* A land just played goes back to the hand as one would take it back at a table, by its double-click: no button. */
        if (o.act === "pass" || o.act === "resolve-all" || o.act === "undo-land") continue;
        const key = actionCard === null ? `${o.act}|${o.label}` : String(o.index);
        if (seen.has(key)) seen.get(key).n += 1; else seen.set(key, {o, n: 1});
      }
      if (!seen.size) return "";
      /* A card that can be used more than one way -- a spell's targets, a cost's sacrifice, a land's colors -- asks which
         in Actions rather than doing the first (Rob, 2026-10-01). */
      const ways = (o) => new Set(d.options.filter((x) => x.act === o.act && x.label === o.label && x.detail).map((x) => x.detail)).size;
      /* One button for all a card can do: its ability where it has one, how many where it has more. */
      const groupVerb = (q, o) => {const kinds = new Set(q.options.filter((x) => x.act === o.act && x.label === o.label).map((x) => x.ability || "")).size;
        return o.act === "activate" && kinds > 1 ? `${o.label}: ${kinds} abilities` : verbFor(o);};
      const each = ({o, n}) => actionCard === null && !["undo-mana","undo-land","undo-play"].includes(o.act)
        ? `<button type="button" class="v-button compact" data-action="board-choose" data-card="${o.cardId}" data-group="${e(o.label)}" data-act="${e(o.act)}"${sending ? " disabled" : ""}>${askHtml(groupVerb(d, o))}</button>`
        : `<button type="button" class="v-button compact" data-action="board-option" data-index="${o.index}" aria-pressed="${picked.includes(o.index)}"${sending ? " disabled" : ""}>${sayHtml(o)}${n > 1 ? ` <span class="cm-muted">×${n}</span>` : ""}</button>`;
      /* One card's offers: its mana abilities one row of symbols. */
      const rows = [...seen.values()], count = new Map(rows.map((r) => [r.o, r.n]));
      if(actionCard !== null && rows.length===1 && selfOnly(rows[0].o)) {
        const o=rows[0].o;
        return `<section class="cm-board-decision" id="cm-board-decision" data-wf="W14"><h2>${e(sourceFor(d,o)?.name || o.label)}</h2>${deskCard()}<div class="cm-decide-actions">${b(verbFor(o),"board-direct",{index:String(o.index),revision:String(view.revision)},true,{disabled:sending || draftRevision !== view.revision})}${b("Cancel","board-action-all")}</div></section>`;
      }
      body = actionCard === null ? rows.map(each).join("") : withManaRow(rows.map((r) => r.o), (o) => each({o, n: count.get(o)}), true);
      return `<section class="cm-board-decision is-also" id="cm-board-decision" aria-label="What you can do">${actionCard === null ? "" : `<button type="button" class="cm-board-back" data-action="board-action-all">${CHEV_LEFT}<span>All actions</span></button>`}${picked.length && targetChoice(d) ? "" : `<h3>${actionCard === null ? "Choose an action" : e(findCard(actionCard)?.name || "Choose an action")}</h3>`}${decisionPick(d,d.options.find(o=>o.index===picked[0]) || rows[0]?.o)}${picked.length && targetChoice(d) ? targetHeading(d,d.options.find(o=>o.index===picked[0])) : ""}${picked.length && targetChoice(d) ? "" : deskCard()}<div class="cm-board-options">${picked.length && targetChoice(d) ? "" : body}</div>${commitReview(d)}</section>`;
    }
    if (["one", "boolean", "index"].includes(d.mode)) {body = reviewReady(d) && targeting ? "" : d.mode === "one" ? grouped(sameStacks(d)) : d.options.map((o) => [o]).map(stackOpt).join(""); foot = commitReview(d);}
    else if (blocking()) {
      body = `<div class="cm-block-layout">${combatStrip()}${blockDraft()}</div>`;
      foot = sendBlocksButton() + (picked.length ? b('Clear','board-block-none',{},false,{disabled:sending}).replace('<button ','<button aria-label="Clear every block" title="Clear every block" ') : '');
    }
    /* WHAT YOU WERE SHOWN (ROB-169): an acknowledgment about cards ("Peek: you look at Maya's hand") draws them, each one
       to read (Card zoom on a click); this seat alone is sent them, in its own decision. OK answers it. */
    else if (d.mode === "ack") {
      const shown = d.options.filter((o) => o.cardId !== undefined && o.label);
      if (shown.length) body = `<div class="cm-board-shown">${shown.map((o) => card(shownCard(o.cardId), {where: "peek", action: "board-zoom-open"})).join("")}</div>`;
      foot = b("OK", "board-confirm", {}, true, {disabled: sending});
    }
    else if (d.mode === "many") {
      body = proliferating(d) ? proliferateGroups(d, sameStacks(d), landGroup) : grouped(sameStacks(d));
      body = lookedRow(d) + body;
      const ok = picked.length >= d.min && picked.length <= d.max;
      foot = `<span class="cm-muted">${picked.length} chosen · ${d.min === d.max ? d.min : `${d.min} to ${d.max}`}</span>${b("Confirm", "board-confirm", {}, true, {disabled: !ok || sending})}`;
    } else if (d.mode === "order") {
      body = d.options.map((o) => opt(o, picked.includes(o.index) ? ` data-order="${picked.indexOf(o.index) + 1}" aria-description="Number ${picked.indexOf(o.index) + 1} in your order; press to take it out"` : "")).join("");
      /* NOTHING PRINTED UNDER THE CHOICES (ROB-554; Rob, 2026-11-25: "we don't need to be printing the selections below the
         selections. They just simply need to have a number indicator placed onto the selected row"): with many triggers the
         order written out again under them pushed Confirm and Cancel out of the pop-up. A chosen row carries its number
         (`data-order`); pressing it again takes it back out, and the rows after it move up one. */
      /* KEEP THIS ORDER (ROB-734): one press for a player with no preference -- the rows numbered so far, then the rest as listed.
         Only for triggers, where a line says once which way the numbers run: the first onto the stack resolves last (CR 603.3b, 405.5). */
      const ordering = /^order-triggers:/.test(String(d.id)) && d.min === d.options.length;
      if (ordering) body = `<p class="cm-muted cm-order-note">Number 1 goes on the stack first and resolves last.</p>${body}`;
      foot = `${ordering ? b("Keep this order", "board-keep-order", {choice: d.id}, false, {disabled: sending}) : ""}${b("Reset", "board-reset", {}, false, {disabled: !picked.length})}${b("Confirm", "board-confirm", {}, true, {disabled: picked.length < d.min || picked.length > d.max || sending})}`;
    } else if (d.mode === "damage" || d.mode === "amount") {
      if (d.mode === "damage" && !amounts.length) amounts = lethalFirst(d);
      const total = amounts.reduce((n, v) => n + (Number(v) || 0), 0);
      body = d.options.map((o, i) => `<label class="cm-board-amount">${e(o.label)}${o.lethal ? ` <span class="cm-muted">lethal ${o.lethal}</span>` : ""}<input type="number" min="0" max="${o.max ?? d.total}" step="1" value="${amounts[i] ?? 0}" data-board-amount="${i}"></label>`).join("");
      foot = `<span class="cm-muted">${total} of ${d.total}</span>${b("Confirm", "board-confirm", {}, true, {disabled: total !== d.total || sending})}`;
    } else body = `<p class="cm-muted">This board cannot answer a "${e(d.mode)}" choice yet.</p>`;
    if(d.kind!=='priority')foot += stepBackButton() + b('Cancel','board-flow-cancel',{},false,{disabled:sending});
    if(!foot && targeting) {
      const decline=d.options.find(o=>o.decline && (d.optional || o.optional));
      foot=decline ? b(`Don't ${(d.options.find(o=>o.effect)?.effect || "continue").toLowerCase()}`,"board-decline",{index:String(decline.index)}) : "";
    }
    /* A question in the card's own words ("When this creature enters, you may search ...") is a sentence to read, not a
       heading: it is set as one (Rob, 2026-10-01: a choice is a pop-up where the player selects). */
    const sentence = askOf(d).length > 48;
    const forRun = forRunNote(d) + rewindNote(d);
    return `<section class="cm-board-decision${blocking() ? " is-blocking" : ""}${d.mode === "order" ? " is-order" : ""}" id="cm-board-decision" data-choice-id="${e(d.id)}" data-match-id="${e(view.matchId)}" aria-label="${e(askOf(d))}">${decisionPick(d,d.options.find(o=>o.index===picked[0]))}${reviewReady(d) && targeting && choiceTargets(d.options.find(o=>o.index===picked[0])).length ? targetHeading(d,d.options.find(o=>o.index===picked[0])) : blocking() ? "" : `<h2>${askHtml(askOf(d))}</h2>`}${forRun}${targeting && d.mode !== "many" ? `<ol class="cm-steps"><li class="${reviewReady(d) ? '' : 'is-now'}">Pick</li><li class="${reviewReady(d) ? 'is-now' : ''}">Review</li></ol>` : ""}${reviewReady(d) && targeting ? "" : deskCard()}
      <div class="cm-board-options">${body}</div>${foot ? `<div class="cm-board-decision-foot">${foot}</div>` : ""}</section>`;
  }
  /* What the room asks, and what is on the stack, floated over the surface under the strip. Priority is not
     floated: its cards are bright, and the rest is under "You can also ▾" beside the pass. */
  /* The turns that went by, over the board where the room's questions are: each turn's line and what it held, the
     newest turn now yours or named. Seven lines a turn at most; the History has the rest. */
  function went() {
    if (!wentBy || view.status === "finished") return "";
    const w = wentBy, span = w.from === w.to ? `Turn ${w.from} went by` : `Turns ${w.from}–${w.to} went by`;
    const rows = w.turns.map((t) => {
      /* The turn's line names its player, so a line that begins with that name says the rest: "drew a card". */
      const who = t.head.split(" · ")[1] || "", own = (l) => (who && l.startsWith(`${who} `) ? l.slice(who.length + 1) : l);
      const shown = t.lines.slice(0, 7).map(own), more = t.lines.length - shown.length;
      const said = shown.length ? shown.map(e).join(" · ") : "Nothing happened";
      return `<li><strong>${e(t.head)}</strong><span>${said}${more > 0 ? ` · and ${more} more in the History` : ""}</span></li>`;
    }).join("");
    const now = isYou(view.state.turnPlayerId) ? `Turn ${w.now} is yours${view.yourTurn ? `, your ${ordinal(view.yourTurn)}` : ""}.` : `Turn ${w.now} · ${e(nameOf(view.state.turnPlayerId))}`;
    return `<section class="cm-board-decision cm-board-went" aria-label="${e(span)}"><h3>${e(span)}</h3>
      <ol class="cm-board-went-list">${rows}</ol><div class="cm-board-decision-foot"><span class="cm-muted">${now}</span>${b("OK", "board-went-close", {}, false, {cls: "compact"})}</div></section>`;
  }
  /* AN OPTIONAL OFFER NEVER FLOATS (the stabilization plan of 2026-11-19, G1; Rob confirmed it the same day as the pop-up he could
     not close). With the Actions drawer shut, the priority offer ("Tap for mana", "Cast X") used to move into a box over the
     opponents' mats that had no close and grew with the turn (297x216 on turn 1, 560x308 by turn 21 at 1440x900; past the
     bottom of a 390x844 phone). Shut means shut: the tab's badge, the top bar's step button and a press on a card are the ways
     to act, and a required question still pops up. This reverses the older "a collapsed Actions stays actionable" fallback. */
  /* WHAT THE PLAYER MUST RESOLVE POPS UP; WHAT IS OPTIONAL STAYS IN THE PANE (ROB-208; Rob and Luke, 2026-10-28). A question the
     game is waiting on -- a target, a search, a modal choice, a cost, a scry -- is the pop-up's, with the Actions pane open or shut:
     "you have to resolve this" is the point. A priority offer is optional, so it stays in the pane; and the combat declarations
     have their own strip and pane, so they stay too. The mulligan was always the pop-up's.
     ROB-319 (Rob, 2026-10-29) goes further and governs: `decisionPopup` gives the pop-up the whole required sequence, combat
     declarations included, and the Actions module is not drawn while it does; so the pane's waiting line below is only for a
     question the pop-up does not own (a finished game, a spectator). */
  const mandatory = (d) => !!d && d.kind !== "priority" && d.kind !== "draw" && !/^declare-(attackers|blockers):/.test(String(d.id || ""));
  const actionsBody = () => {
    const d = view.decision;
    if (mandatory(d)) return `<p class="cm-muted cm-board-pending" role="status">◆ Answer the question first.</p>`;
    return decision() || `<p class="cm-muted">${e(waitingText() || "Choose a card or continue your turn.")}</p>`;
  };
  function ask() {
    const d = view.decision, side = moduleSide('actions');
    if(decisionPopup())return `<div class="cm-board-ask cm-decision-slot cm-required-popup${flowPaused ? " is-paused" : ""}" id="cm-decision-slot" role="dialog" aria-modal="${flowPaused ? "false" : "true"}" aria-label="${e(d.title)}" tabindex="-1">${decision()}</div>`;
    const visible = !/^mulligan:/.test(d?.id || '') && !mandatory(d) && !actionsShut && (phone() ? stageRail : side === 'left' ? stageRail : side === 'right' ? stageSide : false);
    const inner = `${went()}${moduleSide('stack') ? '' : stack()}${!visible && d && !['draw', 'priority'].includes(d.kind) ? decision() : ''}`;
    return `${phone() ? swapBar('phone') : ''}<div class="cm-board-ask cm-decision-slot" id="cm-decision-slot" aria-label="Current decision"${inner ? '' : ' hidden'}>${inner}</div>`;
  }
  const alsoCount = () => {const d = view.decision; return d && d.kind === "priority" ? new Set(d.options.filter((o) => o.act !== "pass" && o.act !== "resolve-all" && o.act !== "undo-land").map((o) => `${o.act}|${o.label}`)).size : 0;};
  function alsoButton() {
    if(decisionPopup() || moduleSide("actions")) return "";
    const d = view.decision;
    if (!d || d.kind !== "priority" || view.status === "finished") return "";
    if (!alsoCount()) return "";
    return `<span class="cm-board-tools">${opens(b(`You can also ▾`, "board-also", {}, false, {cls: `compact${alsoOpen ? " is-on" : ""}`}), alsoOpen)}${alsoOpen ? `<div class="cm-board-menu cm-board-also" role="dialog" aria-label="What you can do">${decision()}</div>` : ""}</span>`;
  }
  /* YOUR HAND on its slate tray (item 14): ✋ (Show hand) with the count beside it, and what is in it by type -- Land,
     Creature, Instant (any card with flash too), Other -- each as X/Y, castable now over in hand. Castable is what the
     decision offers for the card, the same fact that brightens it. */
  const HAND_TYPES = ["Land", "Creature", "Instant", "Other"];
  const handType = (c) => !c.name ? "Other" : c.types.includes("Land") ? "Land"
    : c.types.includes("Instant") || (c.keywords || []).some((k) => /^flash$/i.test(k)) ? "Instant" : c.types.includes("Creature") ? "Creature" : "Other";
  function handTypes(cards) {
    const n = Object.fromEntries(HAND_TYPES.map((k) => [k, [0, 0]])), live = view.decision && !sending;
    for (const c of cards) {const k = handType(c); n[k][1] += 1; if (live && optionsFor(c.cardId).length) n[k][0] += 1;}
    return `<ul class="cm-board-hand-types" aria-label="Castable now, of each type in your hand">${HAND_TYPES.map((k) => `<li data-type="${k}"${n[k][0] ? ' class="is-live"' : ""} aria-label="${k}: ${n[k][0]} of ${n[k][1]} castable now" title="${k}: ${n[k][0]} castable now / ${n[k][1]} in hand"><span>${k}</span><b>${n[k][0]}/${n[k][1]}</b></li>`).join("")}</ul>`;
  }
  /* TURN RESOURCES (Rob's note 9, 2026-10-11: "by land and by card type: how many can be played this turn, how many in
     all, and the mana tapped"). Everything here is read from the view and the decision, nothing worked out: castable is
     what the decision offers for the card (the fact that brightens it); the lands are the mat's, untapped over all, by
     name; the pool is the player's mana as the room sends it. */
  const RES_TYPES = ["Land", "Creature", "Instant", "Sorcery", "Artifact", "Enchantment", "Planeswalker"];
  const resType = (c) => !c.name ? "Other" : c.types.includes("Land") ? "Land"
    : (c.types.includes("Instant") || (c.keywords || []).some((k) => /^flash$/i.test(k))) ? "Instant" : RES_TYPES.find((t) => c.types.includes(t)) || "Other";
  function turnResources() {
    const me = players()[view.seat];
    if (!me) return "";
    const live = view.decision && !sending, hand = me.zones.Hand.cards, field = controlledCards(me.playerId);
    const byType = Object.fromEntries([...RES_TYPES, "Other"].map((t) => [t, {now: 0, all: 0}]));
    for (const c of hand) {const t = resType(c); byType[t].all += 1; if (live && optionsFor(c.cardId).length) byType[t].now += 1;}
    const typeRows = [...RES_TYPES, "Other"].filter((t) => byType[t].all || t !== "Other").map((t) => `<li data-type="${t}"${byType[t].now ? ' class="is-live"' : ""}><span>${t === "Instant" ? "Instant · flash" : t}</span><b>${byType[t].now}/${byType[t].all}</b></li>`).join("");
    const lands = field.filter((c) => c.types.includes("Land")), untapped = lands.filter((c) => !c.tapped).length;
    const byLand = new Map();
    for (const c of lands) {const k = c.name || "A face-down land"; const r = byLand.get(k) || {up: 0, all: 0}; r.all += 1; if (!c.tapped) r.up += 1; byLand.set(k, r);}
    const BASICS = ["Plains", "Island", "Swamp", "Mountain", "Forest"];
    const landRows = [...byLand].sort((a, b) => (BASICS.indexOf(a[0]) === -1 ? 9 : BASICS.indexOf(a[0])) - (BASICS.indexOf(b[0]) === -1 ? 9 : BASICS.indexOf(b[0])) || a[0].localeCompare(b[0]))
      .map(([name, r]) => `<li${r.up ? ' class="is-live"' : ""}><span>${e(name)}</span><b>${r.up}/${r.all}</b></li>`).join("");
    const pool = me.mana.reduce((n, m) => n + m.amount, 0);
    const pips = me.mana.filter((m) => m.amount > 0).map((m) => `<span class="cm-res-pip" data-color="${e(m.color)}" aria-label="${m.amount} ${e(m.color)}"><i></i>${m.amount}</span>`).join("");
    const castable = live ? new Set(view.decision.options.filter((o) => o.cardId !== undefined && ["cast", "play-land", "activate"].includes(o.act)).map((o) => o.cardId)).size : 0;
    return `<section class="cm-resources" aria-label="Turn Resources">
      <h3>This turn</h3>
      <ul class="cm-res-list cm-res-summary"><li><span>Land drop</span><b>${me.landsPlayed ? "used" : "1 left"}</b></li><li><span>Mana in pool</span><b>${pool}</b></li><li><span>Lands untapped</span><b>${untapped}/${lands.length}</b></li><li><span>Lands tapped</span><b>${lands.length - untapped}</b></li><li><span>Cards you can use now</span><b>${castable}</b></li></ul>
      ${pips ? `<div class="cm-res-pips" aria-label="Mana pool">${pips}</div>` : ""}
      <h3>Your hand by type <span class="cm-muted">castable now / in hand</span></h3>
      <ul class="cm-res-list" aria-label="Your hand by type">${typeRows}</ul>
      <h3>Your lands <span class="cm-muted">untapped / all</span></h3>
      <ul class="cm-res-list" aria-label="Your lands by name">${landRows || `<li class="cm-muted"><span>No lands on your board yet.</span></li>`}</ul>
      <p class="cm-muted">Castable is what the game offers you for the card right now, the same fact that lights it. ${live ? "" : "Nothing is castable while it is not your decision."}</p></section>`;
  }
  /* The bar under a card to read (item 18): dragged, the card takes more of the column or less, the rest below. */
  const splitBar = (k) => `<div class="cm-board-splitbar">${grip(k, "The card's share of the column: drag, or use the arrow keys", Math.round(splitOf(k) * 100), [SPLIT[0] * 100, SPLIT[1] * 100])}</div>`;
  /* SHOW HAND (the handoff's two states). Contemplate: the board dims and the hand fans in an arc, 170px cards
     turned 5° apiece, 132px apart. Held: the card chosen floats at 190px in a brass ring with what it can do,
     the rest waiting below. Nothing is done until a button (or Enter) says so. */
  /* In the order the player put it (ROB-689), a card drawn since at the end; everything that reads the hand by place reads this. */
  const handSection = () => `${view.seat}:hand`;
  const myHand = () => (players()[view.seat] ? arrangedCards(players()[view.seat].zones.Hand.cards, handSection()) : []);
  function reorderHand(id, targetId, after) {
    const order = myHand().map((c) => String(c.cardId)).filter((x) => x !== String(id)), at = order.indexOf(String(targetId));
    if (at < 0) return;
    order.splice(at + (after ? 1 : 0), 0, String(id));
    const key = cardOrderKey(handSection()); cardOrders.set(key, order); keep(key, JSON.stringify(order));
    draw();
  }
  function showHand() {
    if (!showing) return "";
    const cards = myHand(), n = cards.length;
    const close = `<button type="button" class="v-button compact cm-hand-close" data-action="board-hand-close" aria-label="Put the hand away">✕</button>`;
    if (showing === "held") {
      const c = cards.find((x) => x.cardId === held);
      if (!c) {showing = "fan"; return showHand();}
      const opts = optionsFor(c.cardId);
      const acts = opts.map((o, i) => `<button type="button" class="v-button${i === 0 ? " primary" : ""}" data-action="board-hand-do" data-index="${o.index}"${sending ? " disabled" : ""}>${sayHtml(o)}${i === 0 ? " · Enter" : ""}</button>`).join("");
      return `<div class="cm-hand-show is-held" role="dialog" aria-modal="true" aria-label="${e(c.name)}, held">${close}
        <div class="cm-hand-held">${card(c, {where: "held", action: "board-hand-back"})}</div>
        <div class="cm-actions cm-hand-acts">${acts || `<span class="cm-muted cm-hand-why">${e(c.why || "Nothing to do with it now.")}</span>`}${b("Back to hand", "board-hand-back")}</div>
        <div class="cm-hand-rest">${cards.filter((x) => x.cardId !== held).map((x) => card(x, {where: "rest", action: "board-hand-hold"})).join("")}</div></div>`;
    }
    const fanned = cards.map((c, k) => {const o = k - (n - 1) / 2; return `<div class="cm-hand-slot" style="--o:${o};--a:${Math.abs(o)}" data-key="${k + 1}">${card(c, {where: "fan", action: "board-hand-hold"})}<span class="cm-hand-key">${k + 1}</span></div>`;}).join("");
    return `<div class="cm-hand-show" role="dialog" aria-modal="true" aria-label="Your hand">${close}
      <header><h2>Your hand · ${n}</h2><p class="cm-muted">${phone() ? "Swipe to browse · tap a card to hold it up · bright = castable now" : `Hover to read · click to choose · 1–${Math.min(9, n) || 1} keys · Space or ✕ to put it away · bright = castable now`}</p></header>
      <div class="cm-hand-fan" style="--gaps:${Math.max(1, n - 1)}">${fanned}</div></div>`;
  }
  /* CARD ZOOM. A card under the pointer a moment is shown large at the center of the screen (Rob, 2026-09-29: the
     pop-up centered, and larger); in Full screen it fills the right column instead. A long press, or a right
     click, opens it with what can be done with it. */
  function findCard(cardId) {
    for (const p of players()) for (const c of visibleCards(p)) if (c.cardId === cardId) return c;
    return null;
  }
  // One read-only inspector for every view. Resolve references from this seat's current
  // projection, never from a name supplied by an element or a hidden catalog lookup.
  function inspectedCard() {
    if (!inspection || inspection.matchId !== view?.matchId) return null;
    let c;
    if (inspection.kind === "stack") c = view.state.stack.find(s => String(s.stackId) === inspection.id);
    else if (inspection.kind === "event") c = (view.events || []).find(x => playKey(view.matchId, x) === inspection.id)?.card;
    /* A card named in the History or as a target (ROB-332): found by its name, for the object it named may have left the table. */
    else if (inspection.kind === "named") c = {name: inspection.id};
    else c = findCard(Number(inspection.id)) || shownCard(Number(inspection.id));
    /* The card as it is printed, one press from a permanent that looks like a token (ROB-329): its look taken off. */
    if (c && inspection.original) c = {...c, appearance: undefined};
    return c?.name ? {cardId: -1, types: [], counters: {}, power: null, ...c} : null;
  }
  function inspect(id, kind = "card", automatic = false, original = false) {
    if (!view) return;
    inspection = {id:String(id), kind, matchId:view.matchId, automatic, original};
    if (!inspectedCard()) {inspection = null; return;}
    if (coach.open && !moduleSide("coach")) {coach.open = false; drawCoach();}
    inspectionFrom = C.focusKey(document.activeElement);
    showing = null; held = null;
    peek(null); stackPeek(null); draw();
    document.querySelector("[data-action=board-inspect-close]")?.focus({preventScroll:true});
  }
  /* THE CARD BEING ACTED ON IS READ IN ACTIONS (Rob, 2026-10-25: "whenever I click on a card that can have an action, I
     end up with both the inspection pane and the left side pane. Don't need both. Inspection pane should be within the
     left drawer."): an inspection the board opens by itself -- a card clicked for its actions, an option staged, a cost or
     a target asked for a card -- is drawn at the top of the Actions desk, beside its actions, and no pane opens on the
     right. One a person asks for (🔍, Inspect card) still opens the inspector. */
  const deskInspection = () => !!inspection?.automatic;
  function deskCard() {
    if (!deskInspection()) return "";
    const c = inspectedCard();
    return c ? `<div class="cm-action-card" aria-label="${e(c.name)}" style="--desk-card-w:${deskW()}px">${card(c, {where: "pick", action: "board-zoom-open"})}</div><span class="cm-desk-grip">${grip("deskcard", "The card's size: drag, or use the arrow keys", deskW(), DESK)}</span>` : "";
  }
  function inspector() {
    if (!inspection || deskInspection()) return "";
    const c = inspectedCard();
    return `<aside id="cm-card-inspector" aria-label="Card inspection"><header><h3>${e(c?.name || "Card unavailable")}</h3>${ib("✕", "board-inspect-close", "Close card inspection")}</header>
      ${c ? `<p class="cm-inspection-context">${inspection.kind === "event" ? "Recorded event · card reference" : inspection.kind === "named" ? "Named in the game's history" : inspection.kind === "stack" ? "On the stack" : inspection.original ? "Original card, not how it looks now" : "Current visible card"} · inspection only</p>${card(c, {where:"peek", action:"none"})}${c.oracleText ? `<p>${e(c.oracleText)}</p>` : ""}${c.why ? `<p>${e(c.why)}</p>` : ""}` : `<p>This card is no longer visible in your current game view.</p>`}</aside>`;
  }
  function eventCards() {
    const events = [...(view.events || [])].reverse().filter(x => x.card?.name && !x.card.faceDown).slice(0, 8);
    return events.length ? `<div class="cm-history-cards" aria-label="Inspect recent event cards">${events.map(x => b(x.card.name, "board-inspect", {kind:"event", ref:playKey(view.matchId,x)}, false, {cls:"compact"})).join("")}</div>` : "";
  }
  /* A card this seat was shown in its own decision (ROB-169: a look at another player's hand), which is not on any zone it
     can see: read from the decision, by name. */
  const shownCard = (cardId) => {
    const o = view?.decision?.mode === "ack" ? view.decision.options.find((x) => x.cardId === cardId && x.label) : null;
    if (o) return {cardId: o.cardId, name: o.label, types: [], power: null, counters: {}};
    /* And a card a question shows from a look (ROB-707; `looked`, a dig's every card looked at): its name as it says it. */
    const l = Array.isArray(view?.decision?.looked) ? view.decision.looked.find((x) => x.cardId === cardId && x.label) : null;
    if (l) return {cardId: l.cardId, name: l.label, types: [], power: null, counters: {}};
    /* And a card a question offers from out of sight (offeredCards): its name as the question says it. */
    const c = offeredCards().find((x) => x.cardId === cardId && x.name);
    return c ? {cardId: c.cardId, name: c.name, types: [], power: null, counters: {}} : null;
  };
  function zoom(cardId) {
    if(view?.decision?.kind==="priority")return beginChoice(cardId);
    const c = findCard(cardId) || shownCard(cardId);
    if (!c?.name) return;
    actionCard = cardId; picked = []; draftRevision = view.revision;
    actionsShut = false; openModuleDrawer("actions"); alsoOpen = false;
    if (!phone() && view) inspection = {id: String(cardId), kind: "card", matchId: view.matchId, automatic: true};
    showing = null; held = null; peek(null); draw();
  }
  /* The peek follows the pointer: it is put away when the pointer leaves the card -- and, since a card redrawn or moved
     away from under a still pointer never says it was left (Rob, 2026-10-09: ending the game left a Plains shown large,
     "I couldn't click off of it"), by any press or Escape; and the board redrawn while it waits to show, it shows only if
     a card of that id is still under the pointer (`stillUnder`). A redraw under a still pointer (a notice that times out, a frame
     from the room) puts a new card under it, which says it was entered: the wait already running for that card or picture is kept
     (`peekKey`), not started again, or the pop-up came a third of a second late on every redraw and never on a board that keeps
     redrawing (ROB-581). */
  let peekTimer = null, peekId = null, peekKey = null, pointerAt = null;
  function peek(el) {
    if (el && handDrag?.lifted) return;   /* a card in the hand hides none of the table it is being taken over */
    if (el && peekTimer && peekKey === `card:${Number(el.dataset.card ?? el.dataset.peekCard)}`) return;
    clearTimeout(peekTimer);
    peekTimer = null;
    peekKey = null;
    const old = document.getElementById("cm-board-peek");
    if (!el) {peekId = null; if (old) old.remove(); return;}
    /* The hover always shows the card (Rob, 2026-10-25: "Even when an action to decide on a selected card, my on-hover for
       any card should still work to pop-up the card"; and 2026-10-29, ROB-318: "always, in every circumstance"), the one pinned in
       the inspector too: it had been left out as already shown, and a hover that sometimes does nothing is not one to rely on. */
    const id = el.dataset.card ?? el.dataset.peekCard;
    peekId = Number(id);
    peekKey = `card:${peekId}`;
    peekTimer = setTimeout(() => {
      peekTimer = null;
      peekKey = null;
      if (!el.isConnected && !stillUnder(peekId)) {peekId = null; return;}
      const c = findCard(Number(id)) || shownCard(Number(id));
      if (!c || !c.name || !document.getElementById("cm-board")) return;
      /* Looked up when the delay ends, not before it: a pop-up taken away in between would leave this one built on a detached element. */
      const now = document.getElementById("cm-board-peek");
      const div = now || Object.assign(document.createElement("div"), {id: "cm-board-peek", className: "cm-board-peek"});
      /* Said as well as shown, by the board's status region; the picture itself is not read twice. */
      div.setAttribute("aria-hidden", "true");
      div.innerHTML = card(c, {where: "peek", action: "none"});
      if (!now) document.getElementById("cm-board").append(div);
      placePeek(div);
      say(`Showing ${c.name}`);
    }, 350);
  }
  /* ANY CARD PICTURE POPS UP LARGE (ROB-318; Rob, 2026-10-29: "anywhere a card image is shown the on-hover to show a bigger image of
     the card is active"). A card on the mat, in an option or in the hand has its own hover (`peek`, by card number); a picture
     with no card number of its own -- a seat's commander, the card on top of the stack, an opponent's play held up for ten
     seconds, a card in a card's menu, a picture in a question -- is shown at the same size, from its own source. The pictures
     that are already the large one (the Panel's card, Card zoom, the inspector) and the pop-ups themselves are left alone. */
  const PICTURE = ":is(#cm-board, #cm-board-plays, #cm-card-menu) img[src*='scryfall.']";
  /* The picture under the pointer: the image itself, or, for a pile whose pictures let the pointer through to their button (the
     stack's), its front card. */
  const pictureIn = (el) => el?.closest?.(PICTURE) || el?.closest?.(".cm-stack-pile")?.querySelector(".cm-stack-card:not(.is-back) img") || null;
  /* ...found at the pointer: the top element's, else a picture just under a ring or a label drawn over it (the seat's commander). */
  const pictureAt = (target, at = pointerAt) => pictureIn(target) || (at ? document.elementsFromPoint(at.x, at.y).slice(0, 4).map(pictureIn).find(Boolean) : null) || null;
  const PICTURE_SKIP = ".cm-board-peek, #cm-stack-peek, #cm-card-inspector, .cm-full-pick, .cm-panel-card, .cm-zoom";
  function peekPicture(img) {
    if (!img) {peek(null); return;}
    const src = img.getAttribute("src");
    if (peekTimer && peekKey === `picture:${src}`) return;
    clearTimeout(peekTimer);
    peekKey = `picture:${src}`;
    peekTimer = setTimeout(() => {
      peekTimer = null;
      peekKey = null;
      /* Redrawn while it waited: the same picture, if it is still under the pointer. */
      if (!img.isConnected) {
        const again = pointerAt && pictureAt(document.elementFromPoint(pointerAt.x, pointerAt.y));
        if (!again || again.getAttribute("src") !== src || again.closest(PICTURE_SKIP)) return;
        img = again;
      }
      if (!document.getElementById("cm-board")) return;
      const old = document.getElementById("cm-board-peek");
      const div = old || Object.assign(document.createElement("div"), {id: "cm-board-peek", className: "cm-board-peek"});
      div.setAttribute("aria-hidden", "true");
      div.innerHTML = `<span class="cm-bcard"><img src="${e(img.getAttribute("src"))}" alt="" referrerpolicy="no-referrer"></span>`;
      if (!old) document.getElementById("cm-board").append(div);
      placePeek(div);
    }, 350);
  }
  /* A CARD NAMED IN TEXT POPS UP LARGE TOO (ROB-327, ROB-332; Rob: "I should also be able to hover over the card names to see the on
     hover pop-up of the card"): a name in a History line, or what a spell is aimed at, is a span carrying `data-peek-name` (the card's
     name) -- the card is found by its name, as the stack's entries are, for a name keeps meaning the card after the object it named has
     left. The pointer on it, or the keyboard's focus (such a span has tabindex 0), shows the card at the pop-up's size; leaving, or
     the focus going, puts it away. */
  let namedPeek = null;
  const NAMED = "#cm-board [data-peek-name], #cm-board-plays [data-peek-name]";
  function namePeek(el) {
    if (!el) {if (namedPeek) {namedPeek = null; peek(null);} return;}
    if (namedPeek === el && document.getElementById("cm-board-peek")) return;
    namedPeek = el;
    clearTimeout(peekTimer);
    peekKey = null;
    peekTimer = setTimeout(() => {
      peekTimer = null;
      if (!el.isConnected || !document.getElementById("cm-board") || namedPeek !== el) return;
      const name = el.dataset.peekName, old = document.getElementById("cm-board-peek");
      const div = old || Object.assign(document.createElement("div"), {id: "cm-board-peek", className: "cm-board-peek"});
      div.setAttribute("aria-hidden", "true");
      div.innerHTML = `<span class="cm-bcard"><img src="${e(pictureOf(name))}" alt="" referrerpolicy="no-referrer"></span>`;
      if (!old) document.getElementById("cm-board").append(div);
      placePeek(div);
      say(`Showing ${name}`);
    }, 350);
  }
  /* A STACK ENTRY'S CARD, beside the On the stack box at the hover's size: to its left where the window has the room,
     else below it; within the window either way. One at a time, gone on leaving, on a second tap, or on Escape. */
  let stackShown = null;
  function stackPeek(li) {
    const old = document.getElementById("cm-stack-peek");
    if (!li || !li.isConnected) {stackShown = null; if (old) old.remove(); return;}
    const name = li.dataset.stackName, box = li.closest(".cm-board-stack").getBoundingClientRect();
    stackShown = name;
    const div = old || Object.assign(document.createElement("div"), {id: "cm-stack-peek", className: "cm-board-peek cm-stack-peek"});
    div.setAttribute("aria-hidden", "true");
    div.innerHTML = `<span class="cm-bcard"><span class="cm-bcard-name">${e(name)}</span><img src="${e(pictureOf(name))}" alt="" referrerpolicy="no-referrer"></span>`;
    if (!old) document.getElementById("cm-board").append(div);
    const shown = div.firstElementChild.getBoundingClientRect(), w = shown.width, h = shown.height, gap = 12;
    const left = box.left - w - gap >= 8 ? box.left - w - gap : Math.min(Math.max(8, box.left), innerWidth - w - 8);
    const top = box.left - w - gap >= 8 ? Math.min(Math.max(8, box.top), innerHeight - h - 8) : Math.min(box.bottom + gap, innerHeight - h - 8);
    div.style.left = `${Math.round(left)}px`; div.style.top = `${Math.round(top)}px`;
    div.dataset.side = box.left - w - gap >= 8 ? "left" : "below";
    say(`Showing ${name}`);
  }
  /* BESIDE THE QUESTION, NEVER OVER IT (ROB-385; Rob, 2026-11-01: the hover "should be on the same plane as the pop-up, so it
     should get pushed to whichever side of the pop-up ... has the available width between browser edge and pop-up edge; favoring
     the left, then right, then bottom; we won't use the top. If all 3 of those sides are not wide enough, use the largest ... and
     resize the image to fit with minimal padding, but retain the card's aspect ratio"). With a required pop-up on the screen, the
     big card goes to the first side of it with room for the card at its size; with none, to the side where it can be largest,
     made that large and no larger, its shape kept (the card is a width and an aspect ratio, so only the width is set). With no
     pop-up it stays in the middle. Placed as it is shown and as the board is drawn or fitted. */
  const PEEK_GAP = 12, PEEK_EDGE = 8;
  /* What a card read by hovering stands beside: the question, the graveyard's list (ROB-771), or both together. */
  function besideBox() {
    const all = [...document.querySelectorAll(".cm-required-popup, #cm-pile-list")].map((el) => el.getBoundingClientRect()).filter((r) => r.width);
    if (!all.length) return null;
    const left = Math.min(...all.map((r) => r.left)), top = Math.min(...all.map((r) => r.top)), right = Math.max(...all.map((r) => r.right)), bottom = Math.max(...all.map((r) => r.bottom));
    return {left, top, right, bottom, width: right - left, height: bottom - top};
  }
  function placePeek(div = document.getElementById("cm-board-peek")) {
    if (!div || div.classList.contains("cm-stack-peek")) return;
    const shown = div.querySelector(".cm-bcard");
    div.classList.remove("is-beside"); div.style.left = ""; div.style.top = ""; delete div.dataset.side;
    shown?.style.removeProperty("--bc");
    const p = besideBox();
    if (!shown || !p?.width) return;
    let {width: w, height: h} = shown.getBoundingClientRect();
    const room = {left: [p.left - PEEK_GAP - PEEK_EDGE, innerHeight - 2 * PEEK_EDGE], right: [innerWidth - p.right - PEEK_GAP - PEEK_EDGE, innerHeight - 2 * PEEK_EDGE],
      below: [innerWidth - 2 * PEEK_EDGE, innerHeight - p.bottom - PEEK_GAP - PEEK_EDGE]};
    const scale = (side) => Math.max(0, Math.min(room[side][0] / w, room[side][1] / h));
    let side = ["left", "right", "below"].find((x) => scale(x) >= 1);
    if (!side) {
      side = ["left", "right", "below"].reduce((a, b) => scale(b) > scale(a) ? b : a);
      /* The width set is the card's inside its border, so what the border adds is taken off the room. */
      const border = w - parseFloat(getComputedStyle(shown).width);
      shown.style.setProperty("--bc", `${Math.max(0, Math.floor(w * scale(side) - (border > 0 ? border : 0)))}px`);
      ({width: w, height: h} = shown.getBoundingClientRect());
    }
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
    const x = side === "left" ? p.left - PEEK_GAP - w : side === "right" ? p.right + PEEK_GAP : clamp(p.left + p.width / 2 - w / 2, PEEK_EDGE, innerWidth - PEEK_EDGE - w);
    const y = side === "below" ? p.bottom + PEEK_GAP : clamp(p.top + p.height / 2 - h / 2, PEEK_EDGE, innerHeight - PEEK_EDGE - h);
    div.classList.add("is-beside"); div.dataset.side = side;
    div.style.left = `${Math.round(x)}px`; div.style.top = `${Math.round(y)}px`;
  }
  function stillUnder(id) {
    if (holoOver === id) return true;   /* over a hologram, which is asked again as soon as it is drawn (holoStill) */
    const under = pointerAt && document.elementFromPoint(pointerAt.x, pointerAt.y);
    const el = under && under.closest && under.closest(".cm-board .cm-bcard[data-card], #cm-board [data-peek-card]");
    return !!el && Number(el.dataset.card ?? el.dataset.peekCard) === id && !el.closest(".cm-board-peek");
  }
  /* A PHONE: the shorter side of the screen at most 500px. One Focused view, native whichever way the phone is held (Linear
     ROB-18; Rob, Oct 18: "Go with ... the upright Focused phone layout"): the rail and Camera along the top, the seats, the
     turn and what is asked always in view, and the battlefield with its lands at full width between them, scrolling, the
     piles beneath. Turned sideways, the seats are a column at the right. The hand opens as a drawer from the bottom.
     Camera has no view switch and no Tilt. Codex's design, ported from its Oct 18 prototype (ui-prototypes/phone-focus). */
  const phone = () => Math.min(innerWidth, innerHeight) <= 500;
  function phoneView() {
    const s = view.state, me = players()[view.seat], p = players()[focus] || me, mine = isYou(p.playerId);
    const {step, next} = stepInfo();
    const icon = (glyph, action, label, extra = "") => `<button type="button" class="cm-phone-icon" data-action="${action}" aria-label="${e(label)}" title="${e(label)}">${glyph}${extra}</button>`;
    const rail = `<nav class="cm-phone-rail" aria-label="Board">
      ${icon("✋", "board-show-hand", "Your hand", `<span class="cm-phone-badge">${me.zones.Hand.count}</span>`)}
      <span class="cm-board-tools">${icon(CLOCK, "board-history", "History")}${historyOpen ? historyMenu() : ""}</span>
      ${icon(COACH, "board-coach", "CrankMagic Coach")}
      <span class="cm-board-tools">${stageProfile(me)}</span></nav>`;
    const why = whyAsked();
    const pill = mine
      ? `<div class="cm-phone-pill"><b>T${s.turn}</b><span class="cm-board-step">${e(step)}</span>${next ? `<span class="cm-board-next">Next: ${e(next)}</span>` : ""}
          ${stepBackButton()}${passButton()}${!isYou(view.state.turnPlayerId) ? skipControl(true) : ""}</div>`
      : `<div class="cm-phone-pill"><span>Viewing ${e(p.name)}</span>${b("My board", "board-focus", {seat: String(view.seat)}, false, {cls: "compact"})}${!isYou(view.state.turnPlayerId) ? skipControl(true) : ""}</div>`;
    const seats = [me, ...players().filter((x) => !isYou(x.playerId))];
    const strip = `<aside class="cm-phone-seats" aria-label="Seats">
      ${seats.map((x) => `<button type="button" class="cm-phone-seat${x.playerId === p.playerId ? " is-focus" : ""}" data-action="board-focus" data-seat="${x.playerId}" aria-pressed="${x.playerId === p.playerId}" style="--seat:${seatColor(x.playerId)}">
        ${seatHeader(x,{interactive:false})}</button>`).join("")}
      <div class="cm-phone-rotate">${b("‹", "board-rotate", {by: "-1"}, false, {cls: "compact"})}${b("›", "board-rotate", {by: "1"}, false, {cls: "compact"})}</div></aside>`;
    return `${rail}${cameraMenu()}${strip}<div class="cm-phone-center">${pill}${why ? `<p class="cm-stage-why">${why.html}</p>` : ""}${blocking()?"":combatStrip()}<div class="cm-phone-battlefield" tabindex="0" aria-label="Battlefield, scroll to explore">${mat(p, {size: "phone", head: "none"})}</div><div class="cm-phone-ask">${ask()}</div></div>${boardDrawers()}`;
  }
  /* THE COACH (the handoff's play-coach). It lives beside the board, not inside it, so the views that arrive
     while someone types redraw the board and leave the composer, and whatever is in it, alone. */
  const stepNow = () => {const s = view.state, at = stepAt(s.phase); return s.turn ? `Turn ${s.turn} · ${at < 0 ? "Opening hands" : STEPS[at][0]}` : "Before turn 1";};
  /* What the Coach sees, as the person's AI Coach settings say (AI-6): their hand too, or their board only. */
  const handShared = () => C.state.preferences?.aiCoach?.coachSees !== "board";
  function coachContext() {return `Sees your board${handShared() ? ", hand" : ""} and the ${W.field}${handShared() ? "" : " (your hand withheld)"} · turn ${view && view.state.turn ? view.state.turn : 0}`;}
  let coachInput=null,coachGate={key:null,available:false},coachFocusRequest=null;
  const coachKey=()=>`${C.signedInAs?.() || ''}|${tableId || ''}`;
  function probeCoach() {
    const key=coachKey();if(coachGate.key===key)return;
    const gate=coachGate={key,available:false,ready:false};coachInput=null;coach.thread=[];coach.typing=false;coach.asked++;
    fetch('/api/ai-coach',{credentials:'same-origin',redirect:'manual'}).then(async response=>response.ok?response.json():null).then(result=>{
      if(coachGate!==gate || coachKey()!==key)return;
      gate.available=result?.open===true;gate.ready=true;drawCoach();
    }).catch(()=>{if(coachGate===gate && coachKey()===key){gate.available=false;gate.ready=true;drawCoach();}});
  }
  function focusRequestedCoach(panelEl) {
    const request=coachFocusRequest;if(!request?.armed)return;
    if(!coach.open || request.key!==coachKey() || request.matchId!==view?.matchId){coachFocusRequest=null;return;}
    if(!coachGate.ready && !coachGate.available)return;
    coachFocusRequest=null;
    if(document.querySelector('#cm-dialog[open]') || JSON.stringify(C.focusKey(document.activeElement))!==JSON.stringify(request.from))return;
    const target=panelEl?.querySelector(coachGate.available?'.cm-coach-input':'[data-action=page-help]');
    target?.focus({preventScroll:true});target?.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  function drawCoach() {
    const panelEl=document.getElementById('cm-board-coach');if(!panelEl)return;
    const previous=panelEl.querySelector('.cm-coach-input');if(previous)coachInput=previous;
    panelEl.hidden=!coach.open;if(!coach.open){panelEl.replaceChildren();return;}
    probeCoach();dock();
    const input=coachInput,active=document.activeElement,focused=active===input,selection=input?[input.selectionStart,input.selectionEnd,input.selectionDirection]:null;
    const more=panelEl.querySelector('.cm-coach-more'),questions=panelEl.querySelector('.cm-coach-questions'),thread=panelEl.querySelector('.cm-coach-thread');
    const scroll=thread?.scrollTop || 0,bottom=!thread || thread.scrollHeight-thread.clientHeight-scroll<8;
    const activeKey=active?.closest?.('#cm-board-coach')?C.focusKey(active):null;
    panelEl.innerHTML=globalThis.CrankCoach?.render({field:W.field,open:coach.open,available:coachGate.available,thread:coach.thread,typing:coach.typing,prompts:COACH_PROMPTS,moreOpen:!!more?.open,questionsOpen:!!questions?.open,tableId,context:coachContext()}) || '';
    const replacement=panelEl.querySelector('.cm-coach-input');
    if(replacement && input){replacement.replaceWith(input);if(focused){input.focus({preventScroll:true});input.setSelectionRange(...selection);}}
    else if(replacement)coachInput=replacement;
    if(!focused && activeKey)C.focusFind(activeKey)?.focus({preventScroll:true});
    const next=panelEl.querySelector('.cm-coach-thread');if(next)next.scrollTop=bottom?next.scrollHeight:scroll;
    globalThis.CrankCoach?.bind(panelEl);
    focusRequestedCoach(panelEl);
  }
  /* A question to the Coach: POST /api/ai/coach with the table and the question, nothing more -- the table says what is
     on it (cloud/worker.mjs). Signed in to the library only, the AI door's sign-in answers with a redirect, which a
     fetch cannot follow: the reply is then a link to sign in, which comes back here. Any refusal reads as the door said it. */
  const canAsk = text => !!String(text || '').trim() && !!view && !coach.typing && coachGate.key===coachKey() && coachGate.available===true;
  async function ask_(text) {
    const q = String(text || "").trim();
    if (!canAsk(q)) return;
    const requestKey=JSON.stringify([coachKey(),view.matchId]);
    const here = stepNow(), last = [...coach.thread].reverse().find((m) => m.divider);
    if (!last || last.divider !== here) coach.thread.push({divider: here});
    coach.thread.push({from: "you", text: q});
    coach.typing = true;
    /* Clear chat, closing the board or leaving the table moves `asked` on: a reply still on its way is then dropped. */
    const turn = (coach.asked += 1);
    drawCoach();
    let said;
    try {
      const r = await fetch("/api/ai/coach", {method: "POST", credentials: "same-origin", redirect: "manual",
        /* AI Coach settings (AI-6): "My board only" withholds the hand from what the Coach is sent. */
        headers: {"content-type": "application/json", "x-crankmagic": "ai"}, body: JSON.stringify({tableId, question: q, ...(handShared() ? {} : {hand: false})})});
      if (r.type === "opaqueredirect" || r.status === 401) said = {text: "Sign in to the Coach first: it has its own sign-in, with Google.", signIn: true};
      else {
        const j = await r.json().catch(() => null);
        said = r.ok && j && j.answer ? {text: j.answer, plays: j.plays || [], show: j.show || [], ...(j.threat ? {threat: j.threat} : {})}
          : {text: (j && j.error) || "The Coach could not answer just now. Try again in a moment."};
      }
    } catch {said = {text: "The Coach could not be reached. Try again in a moment."};}
    if (coach.asked !== turn) return;
    if(JSON.stringify([coachKey(),view?.matchId])!==requestKey){coach.typing=false;coach.thread=[];coach.asked++;drawCoach();return;}
    coach.typing = false;
    coach.thread.push({from: "coach", ...said});
    drawCoach();
    /* the reply said by the board's status region: the thread is drawn anew with each message */
    say(`The Coach: ${String(said.text).replace(/\[\[([^\]]{1,200})\]\]/g, "$1")}`);
  }
  function banner() {
    if (view.status === "finished") {
      const {head, line} = endingWords(view);
      /* PLAY AGAIN (ROB-167): the table's next game with the same seats, decks and rules, or Leave the table; Back to the
         table shows the lobby, where everyone's answers are. */
      const again = rematchAsked === null
        ? `${b("Play again", "board-rematch", {accept: "yes"}, true, {disabled: rematchSending})}${b("Leave the game", "board-rematch", {accept: "no"}, false, {disabled: rematchSending})}`
        : "";
      return `<div class="cm-board-over" role="dialog" aria-modal="false" aria-labelledby="cm-board-over-title"><div class="v-panel"><h2 id="cm-board-over-title">${e(head)}</h2><p class="cm-muted">${e(line)}</p>
        ${rematchError ? `<p class="cm-note cm-warning" role="alert">${e(rematchError)}</p>` : ""}
        <div class="cm-actions">${again}${b("Back to the lobby", "board-leave", {}, !again)}${recordButton()}</div></div></div>`;
    }
    const gone = departed(view.seat);
    if (gone) return `<p class="cm-board-banner">${LEFT}</p>`;
    return "";
  }
  const LEFT = "You have left this game; the others play on.";
  /* HOW IT ENDED, IN WORDS (ROB-166): from the room's `ending` (game/room/ending.mjs), who lost and why -- a person knocked
     out by three AI seats lost, and says so, rather than "the game was ended early". A view without `ending` (a room
     before it) keeps the words it always had. */
  const LOSS_WORDS = {life: ["Your life reached 0", "their life reached 0"], poison: ["Ten poison counters", "ten poison counters"],
    "commander-damage": ["21 combat damage from one commander", "21 combat damage from one commander"],
    "empty-library": ["You had to draw from an empty library", "they had to draw from an empty library"],
    effect: ["A card's effect made you lose", "a card's effect made them lose"], conceded: ["You conceded", "they conceded"]};
  const lossWords = (reason, mine) => {const w = LOSS_WORDS[reason]; return w ? w[mine ? 0 : 1] : mine ? "You lost" : "they lost";};
  function endingWords(v) {
    const r = v.result || {}, end = r.ending, me = v.seatId;
    const name = (seatId) => ((v.seats || []).find((s) => s.seatId === seatId) || {}).name || "A player";
    const onlyAi = "With only AI players left, the game ends here.";
    if (end && end.kind === "eliminated") return end.seatId === me
      ? {head: "You lost", line: `${lossWords(end.reason, true)}. ${onlyAi}`}
      : {head: `${name(end.seatId)} lost`, line: `${name(end.seatId)} was the last person in it; ${lossWords(end.reason, false)}. ${onlyAi}`};
    if (end && end.kind === "conceded") return end.seatId === me
      ? {head: "You conceded", line: onlyAi}
      : {head: `${name(end.seatId)} conceded`, line: onlyAi};
    if (end && end.kind === "timed-out") return end.seatId === me
      ? {head: "You ran out of time", line: `You were away too long. ${onlyAi} Its record is kept, as not finished.`}
      : {head: `${name(end.seatId)} ran out of time`, line: `${onlyAi} Its record is kept, as not finished.`};
    if (end && end.kind === "ended") return {head: "The game was ended early",
      line: `${end.seatId === me ? "You" : name(end.seatId)} ended it for everyone. Nobody lost; its record is kept, as not finished.`};
    if (end && end.kind === "draw") return {head: "A draw", line: "Everyone still in it lost at once."};
    const you = r.winner === me;
    const head = r.endedBy !== undefined || r.reason === "ended early" ? "The game was ended early"
      : you ? "You won" : r.winner ? `${name(r.winner)} won` : "The game is over";
    const line = r.reason === "ended early" ? "Nobody lost. Its record is kept, as not finished." : r.reason ? `${r.reason[0].toUpperCase()}${r.reason.slice(1)}.` : "";
    return {head, line};
  }
  /* PLAY AGAIN (ROB-167; the table's `POST .../rematch {accept}`, game/room/table.mjs): answered once from the banner. A
     game over in the room reaches the table a moment later (its alarm), so "still being played" is tried again for a few
     seconds before it is said. Then the lobby, which shows every seat's answer and the countdown. */
  let rematchAsked = null, rematchSending = false, rematchError = "";
  async function answerRematch(accept) {
    if (rematchSending || !tableId) return;
    rematchSending = true; rematchError = ""; draw();
    const id = tableId;
    try {
      for (let tries = 0; ; tries += 1) {
        try {await tableApi().api("POST", `${tableApi().tableUrl(id)}/rematch`, {accept}); break;}
        catch (error) {if (tries < 8 && /still being played/.test(String(error && error.message))) {await new Promise((r) => setTimeout(r, 750)); continue;} throw error;}
      }
      rematchAsked = accept;
      C.board.close();
      if (accept) await tableApi().refresh(id); else C.go("table");
    } catch (error) {
      rematchError = String((error && error.message) || error);
    } finally {rematchSending = false; if (document.getElementById("cm-board")) draw();}
  }
  /* ---- MOTION (Rob, 2026-10-12, from the Replit concept: "more fluid, better transitions") ----
     The board is drawn anew at every view, so nothing moves by itself. This is a FLIP pass around a paint caused by a
     new view of the same game: before it, where every card and pile is; after it, a card that changed zone -- played
     from the hand to the mat, drawn from the library into the hand, put from the mat into the graveyard or exile -- is
     flown from where it was to where it is (180 ms to the mat, 220 ms elsewhere), as a copy over the board while the real
     card waits unseen; a card that was tapped or untapped turns where it lies. Reduce motion (Settings, or the device)
     makes every one an instant change: nothing flies. Never more than eight flights a view, and never a hidden card: a
     card that was a back flies as a back. */
  let motionFor = null, turnLit = -1e9;
  const reduced = () => !!(globalThis.CrankMotion && CrankMotion.reduced());
  const FLY_MS = {field: 180, hand: 220, pile: 220};
  function motionSnapshot(host) {
    if (reduced() || phone()) return null;
    const cards = new Map(), piles = new Map();
    for (const el of host.querySelectorAll(".cm-bcard[data-card]")) {
      if (el.closest(".cm-board-peek, .cm-full-pick, .cm-panel-card, .cm-hand-show, .cm-board-mini")) continue;
      const id = Number(el.dataset.card);
      if (cards.has(id)) continue;
      const zone = el.closest(".cm-board-hand") ? "hand" : el.closest(".cm-board-pile") ? `pile:${el.closest(".cm-board-pile").dataset.zone}` : "field";
      cards.set(id, {rect: el.getBoundingClientRect(), zone, tapped: el.classList.contains("is-tapped"), back: el.classList.contains("is-back")});
    }
    for (const pile of host.querySelectorAll(".cm-mat .cm-board-pile")) {
      const mat = pile.closest(".cm-mat");
      piles.set(`${mat ? mat.dataset.seat : ""}:${pile.dataset.zone}`, pile.getBoundingClientRect());
    }
    return {cards, piles};
  }
  function motionPlay(host, before) {
    if (!before || !view || reduced()) return;
    const after = motionSnapshot(host);
    if (!after) return;
    let flights = 0;
    const seatOf = (el) => {const m = el.closest(".cm-mat"); return m ? m.dataset.seat : String(view.seat);};
    const fly = (el, from, to, ms, {back = false, tilt = 0} = {}) => {
      if (flights >= 8 || !from || !to || (Math.abs(from.left - to.left) < 6 && Math.abs(from.top - to.top) < 6)) return;
      flights += 1;
      const ghost = el.cloneNode(true);
      ghost.className = `cm-bcard cm-board-flight${back ? " is-back" : ""}`;
      ghost.removeAttribute("data-action"); ghost.removeAttribute("aria-label"); ghost.setAttribute("aria-hidden", "true");
      ghost.style.cssText = `position:fixed;left:${from.left}px;top:${from.top}px;width:${from.width}px;height:${from.height}px;margin:0;z-index:66;pointer-events:none;transform-origin:50% 50%`;
      document.body.append(ghost);
      el.style.visibility = "hidden";
      const sx = to.width / Math.max(1, from.width), sy = to.height / Math.max(1, from.height);
      const a = ghost.animate([{transform: "translate(0,0) scale(1,1) rotate(0deg)"}, {transform: `translate(${to.left - from.left}px,${to.top - from.top}px) scale(${sx},${sy}) rotate(${tilt}deg)`}], {duration: ms, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards"});
      const done = () => {ghost.remove(); el.style.visibility = "";};
      a.finished.then(done, done);
      setTimeout(done, ms + 400);
    };
    for (const [id, now] of after.cards) {
      const was = before.cards.get(id), el = host.querySelector(`.cm-bcard[data-card="${id}"]:not(.cm-board-flight)`);
      if (!el) continue;
      if (was && was.zone !== now.zone) {
        /* hand to the mat, the mat to a pile: from where it was, to where it is */
        fly(el, was.rect, now.rect, now.zone === "field" ? FLY_MS.field : now.zone === "hand" ? FLY_MS.hand : FLY_MS.pile, {back: now.back, tilt: now.zone.startsWith("pile:graveyard") ? 8 : 0});
      } else if (!was && now.zone === "hand") {
        /* drawn: it lifts from the library into the hand */
        fly(el, before.piles.get(`${seatOf(el)}:library`) || null, now.rect, FLY_MS.hand, {back: false});
      } else if (was && was.tapped !== now.tapped && now.zone === "field") {
        /* turned where it lies */
        el.animate([{transform: now.tapped ? "rotate(0deg) scale(1)" : "rotate(90deg) scale(.86)"}, {transform: now.tapped ? "rotate(90deg) scale(.86)" : "rotate(0deg) scale(1)"}], {duration: 160, easing: "ease-out"});
      }
    }
    /* A card that left the mat for a pile whose top is another card: it flies to that pile and fades there. */
    for (const [id, was] of before.cards) {
      if (after.cards.has(id) || was.zone !== "field") continue;
      const c = findCard(id), zone = c ? (players().flatMap((p) => Object.entries(p.zones)).find(([, z]) => z.cards.some((x) => x.cardId === id)) || [])[0] : null;
      if (!zone || !["Graveyard", "Exile"].includes(zone)) continue;
      const owner = c && c.owner !== undefined ? c.owner : view.seat, to = after.piles.get(`${owner}:${zone.toLowerCase()}`);
      if (!to || flights >= 8) continue;
      flights += 1;
      const ghost = document.createElement("div");
      ghost.className = `cm-bcard cm-board-flight${was.back ? " is-back" : ""}`;
      ghost.setAttribute("aria-hidden", "true");
      if (!was.back && c && c.name) ghost.innerHTML = `<img src="${e(pictureOf(c.name, c))}" alt="" referrerpolicy="no-referrer">`;
      ghost.style.cssText = `position:fixed;left:${was.rect.left}px;top:${was.rect.top}px;width:${was.rect.width}px;height:${was.rect.height}px;margin:0;z-index:66;pointer-events:none`;
      document.body.append(ghost);
      const a = ghost.animate([{transform: "translate(0,0) rotate(0deg)", opacity: 1}, {transform: `translate(${to.left + to.width / 2 - was.rect.left - was.rect.width / 2}px,${to.top + to.height / 2 - was.rect.top - was.rect.height / 2}px) rotate(${zone === "Graveyard" ? 10 : -6}deg) scale(.6)`, opacity: .2}], {duration: 240, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards"});
      a.finished.then(() => ghost.remove(), () => ghost.remove());
      setTimeout(() => ghost.remove(), 700);
    }
  }

  /* ---- CALLOUTS (the Replit brief's overlay, fighting-game style): what just happened, called out over the table
     in a bold condensed word with a glyph, a number where there is one, and a line under it saying whose. Red for
     harm, blue for answers, green for growth, gold for value, violet for what fades. Each is read from the difference
     between the last view and this one, never from anything the view does not carry, and never names a hidden card.
     Three at most on screen, the oldest leaving first; each enters in 300 ms, holds 0.9 s plus the Overlay setting's
     share (Settings › Play, 0 to 100: 0 is off), and leaves in 150 ms. Reduce motion shows the final frame and the exit
     alone. The layer lies beside the board, so a view's repaint never takes a callout away mid-word. ---- */
  const overlay = () => {const v = Number(C.playShown("overlay")); return Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 60;};
  const GLYPH = {
    swords: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4l5 1 9 9-2 2-9-9zM21 4l-5 1-9 9 2 2 9-9zM5 17l2 2M17 17l2 2M4 20l3-3M20 20l-3-3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    shield: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`,
    burst: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2 6 6-2-4 5 5 3-6 1 1 6-4-4-4 4 1-6-6-1 5-3-4-5 6 2z" fill="currentColor"/></svg>`,
    heart: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5.3-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.7-8 11-8 11z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`,
    crack: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5.3-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.7-8 11-8 11z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 7l-2 4 3 2-2 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
    trophy: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v5a5 5 0 0 1-10 0zM7 5H4v2a3 3 0 0 0 3 3M17 5h3v2a3 3 0 0 1-3 3M12 13v4M8 21h8M9 17h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    pips: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="16" r="2.5" fill="currentColor"/><circle cx="12" cy="10" r="2.5" fill="currentColor"/><circle cx="18" cy="5" r="2.5" fill="currentColor"/></svg>`,
    bloom: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
    slash: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 6l12 12" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>`,
    seal: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 8l8 8M16 8l-8 8" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>`,
    fade: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12v16H6z" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3 2"/></svg>`,
    crown: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" fill="currentColor"/></svg>`,
  };
  const LIFE_STEPS = new Set(["COMBAT_FIRST_STRIKE_DAMAGE", "COMBAT_DAMAGE"]);
  function calloutsFor(was, next) {
    const out = [], who = (i) => (i === next.seat ? "You" : ((next.state.players[i] || {}).name || `Seat ${i + 1}`));
    const seatName = (seatId) => ((next.seats.find((x) => x.seatId === seatId) || {}).name || seatId);
    const pw = Object.fromEntries(was.state.players.map((p) => [p.playerId, p]));
    if (next.status === "finished" && was.status !== "finished") {
      const r = next.result || {};
      out.push({tone: "value", glyph: "trophy", word: r.winner === next.seatId ? "VICTORY" : "GAME OVER", line: r.winner ? `${r.winner === next.seatId ? "You" : seatName(r.winner)} won` : "", big: true, final: true});
      return out;
    }
    if (next.state.turnPlayerId === next.seat && was.state.turnPlayerId !== next.seat) out.push({tone: "value", glyph: "trophy", word: "YOUR TURN", line: `Turn ${next.state.turn}${next.yourTurn ? ` · your ${ordinal(next.yourTurn)}` : ""}`});
    /* THE MONARCH CHANGES HANDS (ROB-289): once, source ⤳ the new monarch; the first monarch by name alone. */
    const crownOf = (s) => {const m = s.players.find(isMonarch); return m ? m.playerId : null;};
    const crownWas = crownOf(was.state), crownNow = crownOf(next.state);
    if (crownNow !== null && crownNow !== crownWas) out.push({tone: "value", glyph: "crown", word: "MONARCH", line: crownWas === null ? who(crownNow) : `${who(crownWas)} ⤳ ${who(crownNow)}`});
    /* attacks declared against you that were not there before */
    const mine = (s) => ((s.combat && s.combat.attacks) || []).filter((a) => a.defender === next.seat).map((a) => a.attacker);
    const before = new Set(mine(was.state)), incoming = mine(next.state).filter((id) => !before.has(id));
    if (incoming.length) out.push({tone: "harm", glyph: "swords", word: "INCOMING", number: incoming.length > 1 ? `×${incoming.length}` : "", line: `${incoming.length} attacking you`});
    /* something added to a stack that already held something */
    if (next.state.stack.length > was.state.stack.length && was.state.stack.length > 0) {const top = next.state.stack[next.state.stack.length - 1]; out.push({tone: "answer", glyph: "shield", word: "RESPONSE", line: top.name ? `${who(top.playerId)} · ${top.name}` : `${who(top.playerId)} · a face-down spell`});}
    /* life, per seat: in a combat damage step it is a hit; a seat that fell is KO */
    for (const p of next.state.players) {
      const w = pw[p.playerId]; if (!w) continue;
      const d = p.health.life - w.health.life;
      if (p.health.status === "lost" && w.health.status !== "lost") {out.push({tone: "harm", glyph: "seal", word: "KO", line: `${who(p.playerId)} · ${p.health.lossReason || "out of the game"}`, big: true}); continue;}
      if (d < 0 && LIFE_STEPS.has(next.state.phase)) out.push({tone: "harm", glyph: "burst", word: -d >= 10 ? "CRITICAL" : "HIT", number: String(d), line: `${who(p.playerId)} · ${p.health.life}`});
      else if (d < 0) out.push({tone: "harm", glyph: "crack", word: "LIFE", number: String(d), line: `${who(p.playerId)} · ${p.health.life}`});
      else if (d > 0) out.push({tone: "growth", glyph: "heart", word: "LIFE", number: `+${d}`, line: `${who(p.playerId)} · ${p.health.life}`});
      if (p.health.poison >= 10 && w.health.poison < 10) out.push({tone: "harm", glyph: "seal", word: "FATAL", line: `${who(p.playerId)} · 10 poison`, big: true});
      const most = (h) => Math.max(0, ...Object.values(h.commanderDamage || {}));
      if (most(p.health) >= 21 && most(w.health) < 21) out.push({tone: "harm", glyph: "seal", word: "FATAL", line: `${who(p.playerId)} · 21 from a commander`, big: true});
    }
    /* A SPELL THAT CAME AND WENT (Linear ROB-102; events.v1, docs/ui-lane/gameplay-anchor.md): with the stack passed for a
       person who had no answer to it (`passStack`), another player's spell can be cast and resolve between two of their
       views, never seen on the stack. The view's events say so (`cast`, then `resolve`), and so does this: who cast what,
       and that it resolved. Only for a view that moved on (a view sent again repeats its events), never the seat's own
       cast, never a spell still on the stack (that is a RESPONSE, above), at most three; a face-down spell is not named. */
    if (next.revision !== was.revision) {
      const evs = next.events || [], onStack = new Set(next.state.stack.map((x) => x.stackId ?? x.id));
      const resolved = new Set(evs.filter((x) => x.kind === "resolve").map((x) => x.stackId));
      const countered = new Set(evs.filter((x) => x.kind === "countered").map((x) => x.stackId));
      const came = evs.filter((x) => x.kind === "cast" && x.player !== next.seat && !onStack.has(x.stackId) && !countered.has(x.stackId)).slice(0, 3);
      for (const x of came) out.push({tone: "answer", glyph: "shield", word: "CAST",
        line: `${who(x.player)} · ${(x.card && x.card.name) || "a face-down spell"}${resolved.has(x.stackId) ? " · resolved" : ""}`});
    }
    /* the history's new lines: countered, proliferate, tokens */
    const seen = new Set((was.history || []).map((l) => `${l.turn}|${l.text}`));
    for (const l of (next.history || []).filter((l) => !seen.has(`${l.turn}|${l.text}`)).slice(0, 12)) {
      const t = l.text || "";
      if (/\bcountered\b/i.test(t)) out.push({tone: "answer", glyph: "slash", word: "COUNTERED", line: t.slice(0, 60)});
      else if (/\bproliferate/i.test(t)) out.push({tone: "growth", glyph: "pips", word: "PROLIFERATE", line: t.slice(0, 60)});
      else if (/created (\d+)\b.*\btokens?\b/i.test(t)) {const n = /created (\d+)/i.exec(t)[1]; out.push({tone: "value", glyph: "bloom", word: "TOKENS", number: `×${n}`, line: t.slice(0, 60)});}
    }
    /* permanents that left the mat for a graveyard or exile; counters that grew */
    const at = (s) => {const m = new Map(); for (const p of s.players) for (const [zone, z] of Object.entries(p.zones)) for (const c of z.cards) m.set(c.cardId, {zone, c, owner: p.playerId}); return m;};
    const a = at(was.state), b = at(next.state);
    let gone = 0;
    for (const [id, x] of a) {
      const y = b.get(id);
      if (x.zone === "Battlefield" && y && (y.zone === "Graveyard" || y.zone === "Exile") && gone < 2) {gone += 1; out.push(y.zone === "Graveyard" ? {tone: "harm", glyph: "burst", word: "DESTROYED", line: x.c.name || "A face-down permanent"} : {tone: "fade", glyph: "fade", word: "EXILED", line: x.c.name || "A face-down permanent"});}
      if (y && y.zone === "Battlefield" && x.zone === "Battlefield") {
        const grew = ["+1/+1", "loyalty"].map((k) => ((y.c.counters || {})[k] || 0) - ((x.c.counters || {})[k] || 0)).filter((n) => n > 0);
        if (grew.length) out.push({tone: "growth", glyph: "pips", word: "", number: `+${grew.reduce((n, v) => n + v, 0)}`, line: y.c.name || "A face-down permanent"});
      }
    }
    return out.slice(0, 6);
  }
  globalThis.CrankBoard.calloutsFor = calloutsFor;
  /* what Settings' Try plays */
  const SAMPLE_CALLOUT = {tone: "value", glyph: "trophy", word: "YOUR TURN", line: "Turn 9"};
  /* NEVER BEHIND THE GAME (Rob's one-person, three-AI table, Oct 21). The AI seats' turns come in bursts, each view up to
     six callouts, read one every ~0.6 s -- so over a game the queue fell turns behind: the solo run's last screen showed
     "YOUR TURN · Turn 33" on turn 38, over the game-over panel and its buttons. So when a view's callouts come, those
     still waiting from a view more than CALLOUT_STALE_MS before are passed over (a KO, a FATAL and the game's end never
     are), and the game's end clears the queue and the layer: its word is the last. One batch alone is read whole. */
  const CALLOUT_STALE_MS = 2000;
  function queueCallouts(queue, list, now) {
    const stamped = list.map((c) => ({...c, at: now}));
    if (list.some((c) => c.final)) return {queue: stamped, clear: true};
    return {queue: [...queue.filter((c) => c.big || now - c.at <= CALLOUT_STALE_MS), ...stamped], clear: false};
  }
  globalThis.CrankBoard.queueCallouts = queueCallouts;
  let calloutQueue = [], calloutTimer = null;
  function callouts(list) {
    const level = overlay();
    if (!level || !list.length) return;
    const next = queueCallouts(calloutQueue, list, performance.now());
    calloutQueue = next.queue;
    if (next.clear) {
      clearTimeout(calloutTimer); calloutTimer = null;
      const layer = document.getElementById("cm-board-callouts");
      if (layer) layer.replaceChildren();
    }
    if (!calloutTimer) nextCallout();
  }
  /* NEVER OVER A QUESTION (the same run's screens: "LIFE -1" and "LIFE -3" over Discard 1 card's options, "YOUR TURN"
     over the turns gone by). The callouts lie over the table, and a question asked of you is read first: with its panel
     under the layer, the layer moves below it, or above it, whichever has room, then beside it (the ROB-319 pop-up is
     centered, and at 720 tall it leaves room above and below for neither: every callout waited out of sight for as long as
     a question was open), and with room nowhere it waits out of sight. Placed as each callout comes and as the board is
     drawn (fit).
     BEHIND THE POP-UP (ROB-386; Rob, 2026-11-01: "the callouts can go behind the pop-up, but I don't expect those to fire typically
     when the pop-up is up"): a required pop-up is not moved around; the layer stays where it is and is cut where the pop-up lies,
     so a callout passes behind it. The layer sits outside the board, above it, and the pop-up inside it, so no z-index could put
     the one between: the cut is a clip path with the pop-up's box as a hole. */
  function placeCallouts() {
    const layer = document.getElementById("cm-board-callouts");
    if (!layer) return;
    layer.style.top = ""; layer.style.left = ""; layer.style.translate = ""; layer.style.clipPath = "";
    layer.classList.remove("is-hidden");
    const popup = document.querySelector(".cm-required-popup");
    if (popup) {
      const a = popup.getBoundingClientRect(), l = layer.getBoundingClientRect();
      if (!a.width || !layer.children.length || l.bottom <= a.top || l.top >= a.bottom || l.right <= a.left || l.left >= a.right) return;
      /* The layer's own box from (0,0), less the pop-up's box in the layer's terms (the even-odd rule makes the second a hole);
         the outer box reaches well past the layer, so a callout's glow is never clipped where the pop-up is not. */
      const x = a.left - l.left, y = a.top - l.top, far = 4000;
      layer.style.clipPath = `path(evenodd, "M ${-far} ${-far} H ${far} V ${far} H ${-far} Z M ${x} ${y} H ${x + a.width} V ${y + a.height} H ${x} Z")`;
      return;
    }
    const ask = document.querySelector("#cm-board-decision[data-choice-id], .cm-board-went");
    if (!ask || !layer.children.length) return;
    const a = ask.getBoundingClientRect(), l = layer.getBoundingClientRect(), gap = 8;
    if (!a.width || l.bottom <= a.top || l.top >= a.bottom || l.right <= a.left || l.left >= a.right) return;
    /* Out of the middle of the window the layer hangs from its top edge, and never over the turn's actions. */
    layer.style.translate = "0 0";
    const bar = document.querySelector("#cm-board .cm-stage-actions")?.getBoundingClientRect(), least = Math.max(gap, bar?.height ? bar.bottom + gap : 0);
    const beside = (x) => {layer.style.left = `${Math.round(x + l.width / 2)}px`; layer.style.top = `${Math.round(Math.max(least, Math.min(a.top, innerHeight - gap - l.height)))}px`;};
    if (a.bottom + gap + l.height <= innerHeight - gap) layer.style.top = `${a.bottom + gap}px`;
    else if (a.top - gap - l.height >= least) layer.style.top = `${a.top - gap - l.height}px`;
    else if (a.right + gap + l.width <= innerWidth - gap) beside(a.right + gap);   /* the layer is centered on its left (translateX(-50%)) */
    else if (a.left - gap - l.width >= gap) beside(a.left - gap - l.width);
    else layer.classList.add("is-hidden");
  }
  function nextCallout() {
    calloutTimer = null;
    const layer = document.getElementById("cm-board-callouts");
    if (!layer || !calloutQueue.length) {calloutQueue = []; return;}
    const c = calloutQueue.shift(), level = overlay(), still = reduced();
    const el = document.createElement("div");
    el.className = `cm-callout is-${c.tone}${c.big ? " is-big" : ""}`;
    el.style.setProperty("--level", String(level / 100));
    el.innerHTML = `<span class="cm-callout-glyph">${GLYPH[c.glyph] || ""}</span><span class="cm-callout-word">${e(c.word)}${c.number ? `<b>${e(c.number)}</b>` : ""}</span>${c.line ? `<span class="cm-callout-line">${e(c.line)}</span>` : ""}`;
    while (layer.children.length >= 3) layer.firstElementChild.remove();
    layer.append(el);
    placeCallouts();
    if (!still) el.animate([{opacity: 0, transform: "scale(.4) rotate(-6deg) translateY(12px)"}, {opacity: 1, transform: "scale(1.06) rotate(0deg) translateY(0)", offset: .7}, {opacity: 1, transform: "scale(1) rotate(0deg) translateY(0)"}], {duration: 300, easing: "cubic-bezier(.2,.8,.2,1)"});
    const hold = 900 + level * 10 + (c.line ? 400 : 0);
    setTimeout(() => {
      const out = el.animate([{opacity: 1, transform: "scale(1)"}, {opacity: 0, transform: "scale(1.12)"}], {duration: still ? 0 : 150, fill: "forwards"});
      const gone = () => {el.remove(); placeCallouts();};   /* the layer is centered on its own height, so the ones that stay move: its cut and its place are taken again */
      out.finished.then(gone, gone);
      setTimeout(() => el.remove(), 400);
    }, hold);
    /* the next one a beat later, so two in a row are read one at a time */
    calloutTimer = setTimeout(nextCallout, Math.min(700, hold / 3));
  }
  /* Settings' Try: one callout over the table, as loud as the slider stands, with the window out of the way while it plays. */
  actions["board-callout-demo"] = () => {
    if (!overlay()) {C.notice("Callouts are off. Move the slider right to see one.", false, {undo: false}); return;}
    C.settingsPeek?.(1300 + overlay() * 10 + 200); callouts([SAMPLE_CALLOUT]);
  };

  /* WHAT THE OTHER PLAYERS PLAY, HELD UP TO SEE (Rob, 2026-10-21: "AI player's plays should pause and show each card it
     plays as a pop-up on my screen that fades after 10 seconds or I click close on it"). Each spell cast and land played by
     another seat -- from the view's events (events.v1), so one cast and resolved between two of your views is shown too --
     is its card, large, under its player's name, at the side of the table: it fades after PLAY_MS, waits while the pointer
     is on it, and goes at its ✕; a click on the card shows it larger. The newest PLAYS_SHOWN at once. Never a face-down
     card, never your own, and never an event seen before (a view sent again repeats its events; a new game's ids start
     over, so the match is in the key). A view of a game you had not seen before shows nothing: that is history. */
  /* THE QUESTION STEPS ASIDE FOR THE PLAYS (ROB-208; Rob, 2026-10-25: the cards others play "stand beside the question, never across
     it"). The question is the pop-up now, centered, and in a narrow window the held-up plays at the table's side reached it. It moves
     right by the overlap, and no further than the window allows; back when the plays have gone. */
  function stepAside() {
    const slot = document.getElementById("cm-decision-slot"), layer = document.getElementById("cm-board-plays");
    if (!slot) return;
    slot.style.removeProperty("--slot-shift");
    const q = slot.querySelector("#cm-board-decision");
    if (!q || !layer) return;
    const qr = q.getBoundingClientRect();
    let shift = 0;
    for (const pop of layer.querySelectorAll(".cm-play-pop:not(.is-leaving)")) {
      const r = pop.getBoundingClientRect();
      if (r.bottom > qr.top && r.top < qr.bottom && r.right + 12 > qr.left && r.left < qr.right) shift = Math.max(shift, r.right + 12 - qr.left);
    }
    shift = Math.min(shift, Math.max(0, innerWidth - 8 - qr.right));
    if (shift > 0) slot.style.setProperty("--slot-shift", `${Math.round(shift)}px`);
  }
  const PLAY_MS = 10000, PLAYS_SHOWN = 3, playsSeen = new Set();
  const playKey = (matchId, x) => `${matchId}:${x.eventId}`;
  function playsFor(was, next) {
    const all = (next.events || []).filter((x) => (x.kind === "cast" || x.kind === "land") && x.player !== next.seat && x.card && x.card.name);
    const fresh = all.filter((x) => !playsSeen.has(playKey(next.matchId, x)));
    for (const x of fresh) playsSeen.add(playKey(next.matchId, x));
    return was && was.matchId === next.matchId && next.status !== "finished" ? fresh : [];
  }
  globalThis.CrankBoard.playsFor = playsFor;
  /* What a held-up spell or ability was aimed at, as it was cast (the event's `aimed`): ⤳ and the names, under the card. */
  const playAims = (x) => (x.aimedModes?.length ? `<p class="cm-play-aim">${x.aimedModes.map((m) => aimsHtml(m.aimed)).join("")}</p>` : x.aimed?.length ? `<p class="cm-play-aim">${aimsHtml(x.aimed)}</p>` : "");
  function plays(was, next) {
    const list = playsFor(was, next), layer = document.getElementById("cm-board-plays");
    if (!attached || !layer || !list.length) return;
    for (const x of list.slice(-PLAYS_SHOWN)) {
      const name = x.card.name, who = nameOf(x.player);
      const el = document.createElement("section");
      el.className = "cm-play-pop";
      el.style.setProperty("--seat", seatColor(x.player));
      el.setAttribute("aria-label", `${who} ${x.kind === "land" ? "played" : "cast"} ${name}`);
      el.innerHTML = `<header><b>${e(who)}</b><button type="button" class="cm-play-close" tabindex="-1" aria-label="Close ${e(name)}">✕</button></header>
        <button type="button" class="cm-play-card" tabindex="-1" aria-label="${e(name)}"><img src="${e(pictureOf(name))}" alt="" draggable="false" referrerpolicy="no-referrer"></button>${playAims(x)}`;
      let left = PLAY_MS, since = performance.now(), timer = null;
      const gone = () => {clearTimeout(timer); if (!el.isConnected) return; el.classList.add("is-leaving"); stepAside(); setTimeout(() => {el.remove(); stepAside();}, reduced() ? 0 : 600);};
      const run = () => {since = performance.now(); timer = setTimeout(gone, left);};
      el.addEventListener("mouseenter", () => {clearTimeout(timer); left = Math.max(1500, left - (performance.now() - since));});
      el.addEventListener("mouseleave", run);
      el.querySelector(".cm-play-close").addEventListener("click", () => {clearTimeout(timer); el.remove();});
      el.querySelector(".cm-play-card").addEventListener("click", () => inspect(playKey(next.matchId, x), "event"));
      layer.prepend(el);
      while (layer.children.length > PLAYS_SHOWN) layer.lastElementChild.remove();
      stepAside(); setTimeout(stepAside, 800);
      run();
    }
    placePlays();
  }
  // Use Focus's spare ground before covering any of the drawer. Keep the mat clear when the gap narrows.
  function placePlays() {
    const layer = document.getElementById("cm-board-plays"), host = document.getElementById("cm-board");
    if (!layer || !host) return;
    layer.style.removeProperty("--plays-left"); layer.style.removeProperty("--plays-top");
    const mat = host.querySelector(".cm-board-stage .cm-board-mat"), pop = layer.querySelector(".cm-play-pop");
    if (!pop) return;
    if (!phone() && mat) {
      const edge = mat.getBoundingClientRect().left, width = pop.getBoundingClientRect().width;
      const leftPanes = [...host.querySelectorAll(".cm-board-pane, .cm-stage-rail.is-open, .cm-stage-left")];
      const start = Math.max(host.getBoundingClientRect().left, ...leftPanes.map(pane => pane.getBoundingClientRect()).filter(r=>r.width>0&&r.left<innerWidth/2).map(r=>r.right));
      const gap = edge - start;
      const left = gap >= width ? start + (gap - width) / 2 : start + 12;
      layer.style.setProperty("--plays-left", `${Math.max(8, Math.round(left))}px`);
    } else if (!phone()) {
      /* No mat in 3D to stand beside (Rob, 2026-10-26: "the pop-up card images for cards opponents played should never
         overlap the left drawer when its out"): with the drawer out they stand just past it, over the table; folded, they
         keep their place at the edge. */
      const out = [...host.querySelectorAll(".cm-stage-rail.is-open, .cm-board-pane, .cm-stage-left")].map((x) => x.getBoundingClientRect()).filter((r) => r.width > 0 && r.left < innerWidth / 2);
      if (out.length) layer.style.setProperty("--plays-left", `${Math.round(Math.max(...out.map((r) => r.right)) + 12)}px`);
    }
    /* UNDER THE WHOLE LIFE LIST (you are in it now, Rob 2026-10-26): where the cards stand under the caption, they start
       below its last row, however many rows it has, and are sized to still fit three above the window's foot. */
    const cap = host.querySelector(".cm-stage-caption")?.getBoundingClientRect(), at = layer.getBoundingClientRect().left;
    if (!phone() && cap?.width && at < cap.right && at + pop.offsetWidth > cap.left && cap.bottom + 8 > 176) layer.style.setProperty("--plays-top", `${Math.round(cap.bottom + 8)}px`);
    clearQuestion(layer);
  }
  /* NEVER OVER THE QUESTION (Rob, 2026-10-25, his option A): a card held up over a control of what the table is asking you --
     an option, a blocker's tile, Confirm, the pass -- covered it until its ten seconds were up, and the pointer on it held
     it there. The cards move just past the question, onto the table's edge; one that would still cover a control there (a
     window too narrow for both) is put away at once, as one over the keyboard's focus is. What was played is in the History. */
  const QUESTION = "#cm-board-decision :is(button, input, select, textarea), .cm-stage-actions :is(button, [data-action])";
  /* Where a card stands once it has come in: its box in the layer, not its box this frame. Its entrance slides it 30 px from
     the left, and measured mid-slide a card just past the open drawer seemed to cover the drawer's own buttons and was put
     away before it was seen (Rob, 2026-10-26: no card at all with the drawer out). */
  const restingBox = (layer, pop) => {const l = layer.getBoundingClientRect(), left = l.left + pop.offsetLeft, top = l.top + pop.offsetTop;
    return {left, top, right: left + pop.offsetWidth, bottom: top + pop.offsetHeight};};
  function clearQuestion(layer) {
    const controls = [...document.querySelectorAll(QUESTION)].filter((el) => !el.disabled).map((el) => el.getBoundingClientRect()).filter((r) => r.width && r.height);
    const over = (pop) => {const p = restingBox(layer, pop); return controls.some((r) => p.left < r.right && p.right > r.left && p.top < r.bottom && p.bottom > r.top);};
    const pops = [...layer.querySelectorAll(".cm-play-pop")];
    if (!pops.some(over)) return;
    const ask = document.getElementById("cm-board-decision"), width = pops[0].offsetWidth;
    if (ask) {
      const left = Math.round(ask.getBoundingClientRect().right + 14);
      if (left + width <= innerWidth - 8) layer.style.setProperty("--plays-left", `${left}px`);
    }
    for (const pop of pops) if (over(pop)) pop.remove();
  }
  /* For the eye and the pointer: the keyboard's way round the table is the board's own, and what was played is in the History.
     So the pop-ups take no focus and are not read out (as the callouts are not), and one over whatever the keyboard brings
     the focus to is put away at once, never covering it (a11y-board). */
  document.addEventListener("focusin", (event) => {
    const t = event.target;
    if (!t || !t.closest || !t.closest("#cm-board")) return;
    const r = t.getBoundingClientRect();console.log('PLAYS focusin',t.className,t.id,t.dataset&&t.dataset.action,JSON.stringify(r));
    for (const pop of document.querySelectorAll("#cm-board-plays .cm-play-pop")) {
      const p = restingBox(pop.parentElement, pop);
      if (p.left < r.right && p.right > r.left && p.top < r.bottom && p.bottom > r.top) pop.remove();
    }
  });

  /* THE BOARD'S ONE STATUS REGION (WCAG 4.1.3): a polite live region beside the board, not in it, so the board drawn
     again with every view never makes it anew -- a region made anew with its words already in it is heard twice, or
     not at all. What it says is what has just happened to you: the question the table asks, the turns that went by, the
     game's end, the card shown large. Each is said once, when it changes. */
  let saidKey = null;
  function say(text) {
    const el = document.getElementById("cm-board-said");
    if (el && el.textContent !== text) el.textContent = text;
  }
  function announcement() {
    if (!view) return {key: `status:${status}`, text: status === "reconnecting" ? "Reconnecting to the game…" : "Opening the board…"};
    if (status === "reconnecting") return {key: "status:reconnecting", text: "Reconnecting to the game…"};
    if (view.status === "finished") {
      const r = view.result || {}, head = r.endedBy !== undefined || r.reason === "ended early" ? "The game was ended early" : r.winner === view.seatId ? "You won" : r.winner ? `${seatName(r.winner)} won` : "The game is over";
      return {key: `over:${view.matchId}`, text: `${head}.${r.reason && r.reason !== "ended early" ? ` ${r.reason[0].toUpperCase()}${r.reason.slice(1)}.` : ""}`};
    }
    if (departed(view.seat)) return {key: "left", text: LEFT};
    if (wentBy) {
      const w = wentBy, span = w.from === w.to ? `Turn ${w.from} went by.` : `Turns ${w.from} to ${w.to} went by.`;
      return {key: `went:${w.from}:${w.to}`, text: `${span} ${isYou(view.state.turnPlayerId) ? `Turn ${w.now} is yours.` : `Turn ${w.now}, ${nameOf(view.state.turnPlayerId)}.`}`};
    }
    const d = view.decision;
    if (d && sending) return {key: saidKey, text: ""};   /* an answer on its way: nothing new to say until the table's */
    if (d) {
      if(flowPaused)return {key:`flow:${d.id}:paused`,text:`${sentence(d.title)} Resume.`};
      if(choiceFlow){
        const current=CrankChoiceFlow.step(choiceFlow),labels=current.choices.slice(0,6).map(n=>onlySymbols(n.label) ? manaWords(n.label) : n.label);
        /* At Confirm the listener hears what is being confirmed (the trail), not the bare word: the screen shows it, so it is said. */
        const chosen=current.trail.map(n=>n.label).filter(Boolean).slice(-8);
        const text=current.status==='confirm'?`${chosen.length?`${chosen.join(', ')}. `:''}Confirm`:labels.join(', ')+(current.choices.length>labels.length?`, and ${current.choices.length-labels.length} more`:'');
        return {key:`flow:${d.id}:${flowPaused}:${JSON.stringify(choiceFlow.selections)}`,text:`${sentence(flowName(d) || askOf(d))} ${sentence(text)}`};
      }
      {const p=payNow(d);if(p)return {key:`pay:${d.id}:${p.indices.join(',')}`,text:`${d.title}. ${p.paying?'Paying':'Cost'} ${p.cost}. ${p.items.map(x=>`${x.name}${x.mana?` ${x.mana}`:''}`).join(', ')}. ${payPrice(d,p).map(w=>`${w}. `).join('')}${p.left?`{${p.left}} left to pay`:'Confirm'}.`};}
      if (d.kind === "draw") return {key: `ask:${d.id}`, text: `${stepNow()}. Draw card.`};
      if (d.kind === "priority") {const w = waitingText(), why = whyAsked(); return {key: `ask:${d.id}`, text: `${why ? `${why.text}. ` : ""}${stepNow()}. ${w || "Your move"}: ${passLabel()}${alsoCount() ? ", or something else you can do" : ""}.`};}
      const opts = d.options || [], shown = opts.slice(0, 6).map((o) => o.label);
      return {key: `ask:${d.id}`, text: `${askOf(d)}${shown.length ? ` Choices: ${sentence(`${shown.join(", ")}${opts.length > shown.length ? `, and ${opts.length - shown.length} more` : ""}`)}` : ""}`};
    }
    const w = waitingText();
    return {key: `wait:${w}`, text: w};
  }
  function announce() {
    const {key, text} = announcement();
    if (key === saidKey) return;
    saidKey = key;
    say(text);
  }
  /* A view arrives whenever anyone acts; the history's filter keeps its focus and caret through the redraw. */
  function draw() {
    gameChip();
    const active = document.activeElement;
    const coachActive=active?.closest?.('#cm-board-coach')?active:null;
    const coachSelection=coachActive&&typeof coachActive.selectionStart==='number'?[coachActive.selectionStart,coachActive.selectionEnd,coachActive.selectionDirection]:null;
    const caret = active && active.matches && active.matches("[data-board-history-filter]") ? active.selectionStart : null;
    const focusData = active?.closest?.("#cm-board") ? {...active.dataset} : null;
    /* A pop-up shown over a card survives a redraw (ROB-318): the board is rebuilt under the pointer, which removed it and let it
       come back a third of a second later. It is kept only while the pointer is still over something that earns it. */
    const keptPeek = document.getElementById("cm-board-peek");
    render();
    if (keptPeek && !document.getElementById("cm-board-peek")) {
      const under = pointerAt && document.elementFromPoint(pointerAt.x, pointerAt.y), host = document.getElementById("cm-board");
      if (host && under && (under.closest(".cm-board .cm-bcard[data-card], #cm-board [data-peek-card]") || holoOver !== null || pictureAt(under, null))) host.append(keptPeek);
    }
    placePeek();
    if (focusData && Object.keys(focusData).length) {
      const next = [...document.querySelectorAll("#cm-board button, #cm-board input, #cm-board select, #cm-board textarea")].find((el) =>
        Object.entries(focusData).every(([key, value]) => el.dataset[key] === value));
      next?.focus({preventScroll: true});
    }
    stepAside();
    if(coach.open && coachGate.key!==coachKey())drawCoach();
    // Reparenting the connected Coach during paint can blur it without replacing its live controls.
    if(coachActive?.isConnected && !coachActive.closest('[inert]') && document.activeElement===document.body){coachActive.focus({preventScroll:true});if(coachSelection)coachActive.setSelectionRange(...coachSelection);}
    const context = document.getElementById("cm-coach-context");
    if (context && view) context.textContent = coachContext();
    if (caret === null) return;
    const filter = document.querySelector("#cm-board [data-board-history-filter]");
    if (filter) {filter.focus(); filter.setSelectionRange(caret, caret);}
  }
  /* THE RAIL SAYS A GAME IS ON, from any page but the table's (item 19): one line under the page links, back to it. */
  function gameChip() {
    let chip = document.getElementById("cm-game-on");
    if (attached || !tableId || !view) {if (chip) chip.remove(); return;}
    if (!chip) {
      const at = document.querySelector(".cm-sidebar .v-nav-track");
      if (!at) return;
      chip = Object.assign(document.createElement("a"), {id: "cm-game-on", className: "cm-game-on"});
      at.after(chip);
    }
    const over = view.status === "finished", turn = view.state && view.state.turn ? view.state.turn : 1;
    chip.href = `#table?id=${encodeURIComponent(tableId)}`;
    chip.classList.toggle("is-over", over);
    chip.innerHTML = over ? `<b>Game over</b><span>Return</span>` : `<b>Game on</b><span>Turn ${turn}</span><span>Return</span>`;
    chip.setAttribute("aria-label", over ? "Your game is over: return to it" : `Your game is on, turn ${turn}: return to it`);
  }
  /* Drawn anew at every view, the board keeps the focus on the control the keyboard was on (C.keepFocus), holds it in
     Show hand while that is open, and says what has just happened in its status region. */
  let handWas = null, handFrom = null;
  function fitDrawerDecision(host) {
    const decision=host.querySelector('.cm-stage-module[data-module="actions"] #cm-board-decision');
    const drawer=decision?.closest('.cm-drawer'),body=decision?.closest('.cm-module-body'),module=decision?.closest('.cm-stage-module');
    if(!drawer || !body || !module || !decision.getClientRects().length)return;
    // Header wrapping moves the drawer below its nominal rail-top. Budget from its real
    // viewport, keeping the module's foot/grip and padding outside the scrolling choice list.
    decision.style.removeProperty('max-height');
    const number=(el,key)=>parseFloat(getComputedStyle(el)[key])||0;
    const r=decision.getBoundingClientRect(),d=drawer.getBoundingClientRect(),b=body.getBoundingClientRect(),m=module.getBoundingClientRect();
    const bottom=Math.min(innerHeight,d.bottom)-number(drawer,'paddingBottom')-Math.max(0,m.bottom-b.bottom)-number(body,'paddingBottom');
    const room=bottom-(r.top+drawer.scrollTop);
    const explicit=module.classList.contains('has-height')?b.bottom-number(body,'paddingBottom')-r.top:Infinity;
    decision.style.maxHeight=`${Math.max(0,Math.floor(Math.min(room,explicit)))}px`;
  }
  /* DECLARING ATTACKERS IN FOCUS, THE POP-UP STANDS UNDER THE CREATURES IT ASKS ABOUT (ROB-697, for ROB-689's "I should be able to
     drag and drop cards to cause actions": a creature is dragged onto an opponent to attack them). The pop-up was in the middle
     of the window whatever lay there, which in Focus is your board: at 1440x900 it left 15px of your creatures showing over its
     top edge, and none of them at 1280x720; and with the board's top held where the action pop-up's line of words puts it
     (fitStage) none at 1440x900 either. Where the middle of the window would put it over a creature that may attack, it starts
     just under the lowest of them and is no taller than the window leaves below (its list scrolls, crankmagic-stage.css), so it
     grows downward as attackers are named and the creatures stay where a mouse reaches them. It lies over your lands and your
     hand, which that prompt does not use. Where the window leaves too little under them it stays in the middle, as it does in
     3D, on the phone board, for every other prompt, and while you look at another player's board. */
  const ASK_GAP = 8, ASK_EDGE = 12, ASK_LEAST = 260;
  function placeAsk(host) {
    const slot = host.querySelector(".cm-required-popup");
    if (!slot) return;
    slot.removeAttribute("data-under"); slot.style.removeProperty("--ask-top"); slot.style.removeProperty("--ask-max");
    if (mode !== "focus" || !hud() || slot.classList.contains("is-paused") || view?.decision?.kind !== "attackers") return;
    const may = new Set(view.decision.options.map((o) => String(o.cardId)));
    const cards = [...host.querySelectorAll(".cm-stage-big .cm-mat [data-card-section] .cm-bcard[data-card]")].filter((c) => may.has(c.dataset.card));
    if (!cards.length) return;
    const under = Math.ceil(Math.max(...cards.map((c) => c.getBoundingClientRect().bottom))) + ASK_GAP, room = Math.floor(innerHeight - ASK_EDGE - under);
    if (room < ASK_LEAST || slot.getBoundingClientRect().top >= under) return;
    slot.dataset.under = ""; slot.style.setProperty("--ask-top", `${under}px`); slot.style.setProperty("--ask-max", `${room}px`);
  }
  function fitDecisionSlot(host) {
    const slot=host.querySelector('#cm-decision-slot:not([hidden])');if(!slot||phone())return;
    for(const key of ['width','max-width','left','transform','margin-left','margin-right'])slot.style.removeProperty(key);
    const panel=slot.getBoundingClientRect(),parent=slot.offsetParent||slot.parentElement,bounds=parent.getBoundingClientRect();
    const tabs=[...host.querySelectorAll(':scope>.cm-stage-left,:scope>.cm-stage-right')].filter(el=>getComputedStyle(el).visibility!=='hidden').map(el=>({left:el.classList.contains('cm-stage-left'),r:el.getBoundingClientRect()})).filter(x=>x.r.width&&x.r.height);
    const overlaps=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
    if(!tabs.some(x=>overlaps(panel,x.r)))return;
    const left=Math.max(bounds.left+8,...tabs.filter(x=>x.left).map(x=>x.r.right+8)),right=Math.min(bounds.right-8,...tabs.filter(x=>!x.left).map(x=>x.r.left-8));
    if(right<=left)return;
    const width=Math.min(panel.width,right-left),at=left+(right-left-width)/2-bounds.left-parent.clientLeft+parent.scrollLeft;
    slot.style.width=`${width}px`;slot.style.maxWidth=`${width}px`;
    if(getComputedStyle(slot).position==='sticky'){slot.style.marginLeft=`${at}px`;slot.style.marginRight='0px';}
    else{slot.style.left=`${at}px`;slot.style.transform='none';}
  }
  function render() {
    const host = document.getElementById("cm-board");
    if (!host) return;
    controlPeek(null);
    const detail = document.getElementById("cm-control-details");
    if (detail) {
      const c = controlInspection?.matchId === view?.matchId && battlefieldCards().find(c => c.cardId === controlInspection.cardId);
      detail.innerHTML = c ? (foreignControl(c) ? controlDetails(c) : `<p>${e(controlName(c))} is now controlled by its owner, ${e(nameOf(c.owner))}.</p>`) : "<p>This permanent is no longer on this battlefield.</p>";
    }
    if (showing && !handWas) handFrom = C.focusKey(document.activeElement);
    const before = motionFor !== null ? motionSnapshot(host) : null;
    // Keep the player's place through picks and incoming views, but never carry it into another question or game.
    const previousLands=host.querySelector(".cm-board-lands-group");
    if(previousLands && previousLands.dataset.landsFor===view?.decision?.id)landsOpen=previousLands.open?view.decision.id:null;
    const choice = host.querySelector("#cm-board-decision[data-choice-id]");
    const choiceScroll = choice && choice.dataset.choiceId === view?.decision?.id && choice.dataset.matchId === view?.matchId
      ? choice.querySelector(".cm-board-options")?.scrollTop : null;
    const fight = host.querySelector(".cm-combat-groups"), fightPosition = fight && {key: fight.dataset.combatKey, x: fight.scrollLeft, y: fight.scrollTop};
    const blockPositions = new Map([...host.querySelectorAll("[data-block-key]")].map(el => [el.dataset.blockKey, [el.scrollLeft, el.scrollTop]]));
    const rowKey = `${view?.matchId}:${view?.seat}`;
    const drawerPositions=host.dataset.rowScrollMatch===rowKey?[...host.querySelectorAll(':scope>.cm-stage-rail,:scope>.cm-stage-side')].map(el=>({id:el.id,view:host.dataset.view,top:el.scrollTop})):[];
    const main=host.querySelector('.cm-board-main'),focusPosition=main&&host.dataset.rowScrollMatch===rowKey?{seat:main.querySelector('.cm-board-stage>.cm-mat')?.dataset.seat,y:main.scrollTop}:null;
    /* The History's lists keep the place read through a redraw (ROB-332): a line read far back does not jump to the newest. */
    const keptScroll = host.dataset.rowScrollMatch === rowKey ? new Map([...host.querySelectorAll("[data-keep-scroll]")].map((el) => [`${host.dataset.view}:${el.dataset.keepScroll}`, el.scrollTop])) : new Map();
    if (host.dataset.rowScrollMatch !== rowKey) zonePositions.clear();
    else for (const el of host.querySelectorAll('[data-zone-scroll]')) zonePositions.set(`${host.dataset.view}:${el.dataset.zoneScroll}`, [el.scrollLeft,el.scrollTop]);
    if(decisionPopup()){
      if(!popupDrawers)popupDrawers={left:stageRail,right:stageSide};
      if(moduleSide('actions')==='right'){if(!chatOpen)stageSide=false;}else stageRail=false;
    }else if(popupDrawers){stageRail=popupDrawers.left;stageSide=chatOpen||popupDrawers.right;popupDrawers=null;}
    if (pileList) pileList.held = !!document.activeElement?.closest?.("#cm-pile-list");
    C.keepFocus(host, () => paint(host));
    const required=host.querySelector('.cm-required-popup:not(.is-paused)');
        if(required && !inspection && !coach.open && !cameraOpen && !historyOpen && !tableMenuOpen && !C.accountMenuOpen?.() && !document.querySelector('#cm-dialog[open]') && !required.contains(document.activeElement) && !document.activeElement?.closest?.('[data-chat]'))required.querySelector('button:not([disabled]),input:not([disabled])')?.focus({preventScroll:true});
    for(const saved of drawerPositions)if(saved.view===host.dataset.view){const drawer=document.getElementById(saved.id);if(drawer&&host.contains(drawer))drawer.scrollTop=saved.top;}
    const nextMain=host.querySelector('.cm-board-main');if(focusPosition&&nextMain?.querySelector('.cm-board-stage>.cm-mat')?.dataset.seat===focusPosition.seat)nextMain.scrollTop=focusPosition.y;
    host.dataset.rowScrollMatch = rowKey;
    for (const el of host.querySelectorAll("[data-keep-scroll]")) {const top = keptScroll.get(`${host.dataset.view}:${el.dataset.keepScroll}`); if (top) el.scrollTop = top;}
    for (const el of host.querySelectorAll('[data-zone-scroll]')) {const pos=zonePositions.get(`${host.dataset.view}:${el.dataset.zoneScroll}`);if(pos){el.scrollLeft=pos[0];el.scrollTop=pos[1];}}
    for (const el of host.querySelectorAll("[data-block-key]")) {const [x, y] = blockPositions.get(el.dataset.blockKey) || [0, 0]; el.scrollLeft = x; el.scrollTop = y;}
    const options = host.querySelector("#cm-board-decision .cm-board-options");
    if (choiceScroll !== null && options) {
      options.scrollTop = choiceScroll;
      /* ...and the choice in hand stays whole in it, should the list come back shorter (a pick's Confirm row appearing). */
      const held = options.contains(document.activeElement) ? document.activeElement : null;
      if (held) {const r = held.getBoundingClientRect(), b = options.getBoundingClientRect(); if (r.bottom > b.bottom) options.scrollTop += r.bottom - b.bottom + 4; else if (r.top < b.top) options.scrollTop -= b.top - r.top + 4;}
    }
    const nextFight = host.querySelector(".cm-combat-groups");
    if (nextFight && nextFight.dataset.combatKey === fightPosition?.key) {nextFight.scrollLeft = fightPosition.x; nextFight.scrollTop = fightPosition.y;}
    if (before) motionPlay(host, before);
    motionFor = null;
    holdPileList();
    holdHand(host);
    handWas = showing;
    announce();
  }
  /* SHOW HAND IS A MODAL POP-UP (role=dialog, aria-modal; WCAG 2.4.3): while it is open the rest of the board and the
     Coach are inert, so Tab stays in it; it takes the focus as it opens, and gives it back to what had it when it closes. */
  function holdHand(host) {
    const fan = host.querySelector(":scope > .cm-hand-show"), coachEl = document.getElementById("cm-board-coach");
    for (const el of host.children) if (el !== fan) el.inert = !!fan || (el.matches(".cm-stage-rail, .cm-stage-side") && !el.classList.contains("is-open"));
    if (coachEl) coachEl.inert = !!fan;
    if (C.chat.panel) C.chat.panel.inert = !!fan;
    if (fan) {
      if (!fan.contains(document.activeElement)) (fan.querySelector("[data-action=board-hand-do]:not([disabled])") || fan.querySelector(".cm-hand-held .cm-bcard, .cm-hand-fan .cm-bcard") || fan.querySelector(".cm-hand-close")).focus({preventScroll: true});
    } else if (handWas) {
      const back = C.focusFind(handFrom);
      handFrom = null;
      if (back && back.isConnected && !back.closest("[inert]")) back.focus({preventScroll: true});
    }
  }
  function paint(host) {
    // Keep the live Coach node and its draft across board redraws and module moves.
    const liveCoach=document.getElementById("cm-board-coach");
    if(liveCoach && host.contains(liveCoach)) host.after(liveCoach);
    if (!view) {host.innerHTML = `<p class="cm-board-loading">${status === "reconnecting" ? "Reconnecting to the game…" : "Opening the board…"}</p>`; return;}
    host.classList.add('cm-study');
    keepSpots();
    applyHud(host);
    applyHistoryText(host);
    host.toggleAttribute("data-combat", !blocking() && combatAttacks().length > 0);
    if (phone()) {
      host.dataset.view = "focus";
      delete host.dataset.stage; delete host.dataset.shell; globalThis.CrankStage?.unmount();
      host.dataset.phone = innerHeight > innerWidth ? "portrait" : "landscape"; applyScales(host);
      host.innerHTML = `${phoneView()}${showHand()}${banner()}${inspector()}${cardMenuHtml()}`;
      host.insertAdjacentHTML("beforeend", pileListHtml());
      host.insertAdjacentHTML("beforeend", historySizePop());
      placeCardMenu();
      fit();
      placeHistorySize();
      return;
    }
    delete host.dataset.phone;
    applyScales(host);
    host.dataset.view = mode;
    host.dataset.stage = hud() ? "on" : "off";
    host.dataset.coach = coach.open ? (moduleSide("coach") ? "module" : "open") : "shut";
    host.dataset["3d"] = stageEnabled() ? "on" : "off";
    /* The turn moved to another seat a moment ago: this paint's light arrives, crossfading (~600 ms). */
    if (performance.now() - turnLit < 900) host.dataset.turnChanged = "1"; else delete host.dataset.turnChanged;
    host.style.setProperty("--panel-w", `${panelWidth()}px`); setDrawerK(host, "panel", panelWidth());
    host.classList.remove("has-panel");
    host.dataset.shell="shared";
    host.style.setProperty("--stage-left-width", `${paneWidth()}px`); setDrawerK(host, "pane", paneWidth());
    host.dataset.inspecting = inspection && !deskInspection() ? "on" : "off";
    host.innerHTML = `${fullView()}${showHand()}${banner()}`;
    host.insertAdjacentHTML("beforeend", inspector() + cardMenuHtml());
    host.insertAdjacentHTML("beforeend", pileListHtml());
    host.insertAdjacentHTML("beforeend", historySizePop());
    placeCardMenu();
    fit();
    placeHistorySize();
    chatToBottom();
  }

  /* ---- FITTING THE SURFACE TO THE WINDOW ----
     The boards are drawn to the room they have, measured rather than guessed at in CSS (as the lobby's table is):
     Focus's mat the largest
     16:9 beside the pane, with the tray's overlap reserved at its foot; Full screen's cards follow the big board's
     width. Then every row of cards that would run past its zone is overlapped, cards fanning before a board ever
     scrolls or grows (the handoff, D2). */
  let fitting = false, observer = null, fontsAt = "";
  /* Which web fonts of the families the board's words are in are there. Each font's own state is read: document.fonts.check() says yes to one still on its way
     where the computer has a font of that name installed, though the words are drawn in neither. */
  const fontsNow = (host) => {
    const css = getComputedStyle(host), family = (f) => f.trim().replace(/^["']|["']$/g, "");
    const ours = new Set(`${css.fontFamily},${css.getPropertyValue("--font-display")}`.split(",").map(family));
    return [...document.fonts || []].filter((f) => f.status === "loaded" && ours.has(family(f.family))).map((f) => [f.family, f.weight, f.style, f.unicodeRange].join(" ")).sort().join("; ");
  };
  /* Synchronous on purpose: a board drawn and then measured in the same instant is already at its size, so nothing
     is ever painted, or read by a test, at the fallback size for a frame. */
  function fit() {
    if (fitting) return;
    fitting = true;
    try {
      const host = document.getElementById("cm-board");
      if (!host || !view) return;
      const header=host.querySelector(':scope>.cm-stage-top');
      if(header){const combat=header.querySelector('.cm-r4-combat')?.offsetHeight || 0;host.style.setProperty('--hud-top',`${Math.ceil(Math.max(28+30*hudScale()/100,header.offsetHeight-combat))}px`);}
      host.style.setProperty('--full-action-h',`${host.querySelector('.cm-stage-actions')?.offsetHeight || 0}px`);
      host.style.setProperty('--full-action-w',`${host.querySelector('.cm-stage-actions')?.offsetWidth || 0}px`);
      fontsAt = fontsNow(host);
      fitCardCaptions(host,fontsAt);
      /* The hand's tray as it would be at the table's card size (Tools): the room the boards leave it, whatever size the
         hand is now (Rob, 2026-10-09). A larger hand runs on below; a smaller one leaves the boards where they are. */
      const atTableSize = (el, measure) => {
        el.style.setProperty("--hand-scale", String(C.cardScale() / 100));
        try {return measure();} finally {el.style.removeProperty("--hand-scale");}
      };
      host.style.removeProperty("--peek-max");
      const stage = host.querySelector(".cm-board-stage");
      if (stage) {
        /* The mat: the largest 16:9 beside the pane with the hand's tray a full row beneath it, so the hand is whole
           (Rob, 2026-09-30, item 25; the mock's tray over the mat's foot cut the cards off). The tray's card follows the
           mat's width, so the two are settled together -- measured at a guess, then at the mat that leaves it room --
           and a last step makes sure the pair fits the window, since a narrower mat never needs a taller tray. */
        const main = stage.parentElement, box = main.getBoundingClientRect(), tray = main.querySelector(":scope > .cm-board-hand"), GAP = 8, stripH=main.querySelector('.cm-other-seats')?.offsetHeight || 0;
        main.style.setProperty('--seats-strip-h',`${stripH}px`);
        const widest = (trayH) => Math.max(320, Math.floor(Math.min(box.width - 16, (box.height - stripH - 8 - GAP - trayH) * 16 / 9)));
        /* the tray measured at the table's card size: the hand's own size never moves the mat (Rob, 2026-10-09) */
        const trayAt = (w) => {main.style.setProperty("--mat-w", `${w}px`); return tray ? atTableSize(main, () => tray.getBoundingClientRect().height) : 0;};
        let matW = widest(0);
        for (let k = 0; k < 4; k += 1) {const next = widest(trayAt(matW)); if (Math.abs(next - matW) < 1) break; matW = next;}
        
        const trayH = trayAt(matW);
        if (8 + stripH + matW * 9 / 16 + GAP + trayH > box.height) {matW = widest(trayH); trayAt(matW);}
        const mat=stage.querySelector(':scope>.cm-mat'),minimum=()=>{const m=zoneMetrics(mat);return Math.ceil(m.header+(m.fieldMin+m.landMin)*1.2+m.extra+4);};
        let matH=Math.max(matW*9/16,minimum());
        if(matH>matW*9/16+1){matW=Math.max(320,Math.floor(box.width-16));trayAt(matW);matH=Math.max(matW*9/16,minimum());}
        main.style.setProperty('--mat-h',`${Math.ceil(matH)}px`);
        main.style.setProperty("--mat-reserve", "0px");
        main.style.setProperty("--tray-top", `${Math.round(8 + stripH + matH + GAP)}px`);
        /* The card shown large under the pointer is never taller than the mat (Rob, 2026-10-11). */
        host.style.setProperty("--peek-max", `${Math.round(matH)}px`);
      }
      /* The 3D ground's horizon: a third of the way down the window (Rob: the mat bends two thirds to three quarters up). */
      const ground = host.querySelector(".cm-full-ground");
      if (ground) ground.style.setProperty("--horizon-px", `${Math.round(host.clientHeight * 0.3)}px`);
      for (const opp of host.querySelectorAll(".cm-full-other")) {
        const r = opp.getBoundingClientRect();
        opp.style.setProperty("--opp-w", `${Math.round(r.width)}px`);
        /* The seat at the back has a short band: its cards no larger than its three card rows can stand in it. */
        opp.style.setProperty("--opp-bc-max", `${Math.max(26, Math.floor((r.height - 70) / 4.4))}px`);
      }
      /* The card to read, the largest 5:7 its share of the column holds, what it can do under it (item 18). */
      for (const sec of host.querySelectorAll(".cm-panel-pick, #cm-full-pick")) {
        const box = sec.getBoundingClientRect(), opts = sec.querySelector(".cm-board-options"), room = box.height - 20 - (opts && opts.children.length ? opts.getBoundingClientRect().height + 8 : 0);
        sec.style.setProperty("--pick-w", `${Math.max(56, Math.floor(Math.min(box.width - 20, room * 5 / 7)))}px`);
      }
      fitStage(host);
      fitMatSide(host);
      fitPileCaptions(host);
      applySpacing(host);
      overlap(host);
      markScrollingZones(host);
      fitBoardZones(host);
      fitCardRows(host);
      markScrollingZones(host);   /* again: the zones and rows just fitted can now overflow (with no headers on the mat, nothing did before they were fitted) */
      fitZoneNavigation(host);
      fitCombatStrip(host);
      fitSwapBar(host);
      dock(); placeChat();
      /* THE QUESTION HELD TO THE WINDOW in Focus (ROB-26's blocking, Oct 20): it floats into a board that
         scrolls, so a long draft or an open "All block options" pushed No blocks and Confirm below the window. It is as
         tall as the window leaves below its top, and its middle scrolls (crankmagic-stage.css). Focus starts it lower
         than Table, so the room is measured, not assumed -- last, once everything above it has its size. */
      fitDecisionSlot(host);
      fitDrawerDecision(host);
      const ask = host.querySelector(".cm-board-main>.cm-board-ask, .cm-board-tabletop>.cm-board-ask");
      if (ask) ask.style.maxHeight = `${Math.max(160, Math.floor(innerHeight - ask.getBoundingClientRect().top - 12))}px`;
      placeAsk(host);   /* before what stands beside the pop-up is placed */
      placeCallouts();
      placePileList();
      placePeek();
      placePlays();
      holo(host);
    } finally {fitting = false;}
    placeHistorySize();
  }
  /* THE HOLOGRAM STANDEES (ROB-369, H0; crankmagic-holo.js): in the 3D view, each creature in the combat on the table stands
     up from its card as its art in light, goes at what it attacks and dissolves where it dies. Settings › Play: Holograms
     (on unless switched off) and Effects, the smoke and glow over them (0 to 100, 60 unless set). Phones draw no 3D view. */
  const holoPrefs = () => {const v = Number(C.playShown("effects")); return {on: C.playShown("holograms") !== false, effects: Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 60};};
  function holo(host) {
    const region = host.querySelector(".cm-stage-region"), p = holoPrefs();
    globalThis.CrankHolo?.update(view, region, {on: !!region && stageEnabled() && p.on, effects: p.effects, reduced: reduced()});
    holoStill();
    fightCamera(host);
  }
  /* THE CAMERA INTO THE FIGHT (ROB-369; Rob, 2026-11-01: "a tiltable three-dimensional experience"): in the 3D view, while a
     combat is on the table, the camera eases a little lower (FIGHT.tilt degrees), a little closer (FIGHT.zoom) and part of the
     way (FIGHT.pan) toward the middle of the fight, from wherever the player left it; at the end of combat it eases back. It
     never fights the player: a wheel, a drag, a held look or a Camera slider during the fight keeps the view where it is then
     (foldFight: the offset becomes the player's own camera) and nothing eases back. Reduce motion: the camera does not move.
     YOUR SIDE STAYS IN THE WINDOW (ROB-766): 10% closer and part of the way across took your piles off the right edge and your
     board's foot under the window's. So the camera goes only as far as leaves your whole board on the stage (fitFight): closer
     and across by the share `near` of it, lower by the share `low`, each the most that fits. Where the player's own view
     already leaves part of your board off the stage, that is the view they chose, and the camera moves as it always did. */
  const FIGHT = {tilt: 8, zoom: .1, pan: .3, ms: 700};
  const fight = {k: 0, to: 0, from: 0, t0: 0, raf: 0, pan: {x: 0, y: 0}, folded: false, near: 1, low: 1, key: ""};
  const fightOpts = (o) => {
    if (!(fight.k > 0)) return o;
    const k = fight.k * fight.near, p = camera.pan || {x: 0, y: 0};
    return {...o, tilt: o.tilt + FIGHT.tilt * fight.k * fight.low, zoom: Math.min(CAMERA_MAX, o.zoom * (1 + FIGHT.zoom * k)), pan: {x: p.x + (fight.pan.x - p.x) * FIGHT.pan * k, y: p.y + (fight.pan.y - p.y) * FIGHT.pan * k}};
  };
  /* How tall your board must be for what stands on it, at the smallest card it draws (ROB-782): the taller of its two rows of piles, each a card and its count,
     and its battlefield and lands (fitBoardZones). Both follow the widest number a card must hold, which another computer's fonts draw wider. */
  const FRONT_CARD = 32, FRONT_GAP = 6;
  function frontNeed(region) {
    const mat = region.querySelector(".cm-stage-front .cm-mat"), piles = [...(mat?.querySelectorAll(".cm-board-pile") || [])];
    if (!piles.length || !mat.querySelector(".cm-mat-grid .cm-board-field")) return 0;
    const least = Math.max(FRONT_CARD, parseFloat(mat.style.getPropertyValue("--caption-card-min")) || 0), {extra, header} = zoneMetrics(mat);
    /* A caption's own height and its pile's frame, rounded up once. The pile less its card is two rounded heights: with a caption of a part of a px it came to one or
       the other of two values by the size the cards were last drawn at, and the table to two sizes. */
    const px = (css, ...keys) => keys.reduce((sum, key) => sum + (parseFloat(css[key]) || 0), 0);
    const words = Math.ceil(Math.max(...piles.map((p) => {
      const caption = p.querySelector("figcaption");
      return px(getComputedStyle(p), "paddingTop", "paddingBottom", "borderTopWidth", "borderBottomWidth") + (caption ? px(getComputedStyle(caption), "height") : 0);
    })));
    const zones = 2 * (Math.ceil(least * cardRow(mat) + 4) + 8) * 1.2 + extra + header;
    return Math.ceil(Math.max(zones, 2 * (Math.ceil(least * 1.4) + words) + FRONT_GAP + 4)) + 2;
  }
  function fitFight(box, o) {
    if (!(fight.k > 0)) return;
    /* Found once for a move, at its far end, and again only when the stage, the player's camera or the fight's middle changes: not at every frame. */
    const key = JSON.stringify([box.width, box.height, fight.pan, o.tilt, o.zoom, o.pan, o.reach, o.area, o.boards, o.foes, o.frontMin, o.landTop, o.mats.length, o.background]);
    if (key === fight.key) return;
    fight.key = key; fight.near = fight.low = 1;
    const now = fight.k; fight.k = 1;
    try {limitFight(box, o);} finally {fight.k = now;}
  }
  function limitFight(box, o) {
    const S = globalThis.CrankStage, rest = S.sideMargins(box, o);
    if (Math.min(...rest) < 0) return;
    const keep = S.SIDE_KEEP.map((n, i) => Math.min(n, rest[i]) - .01), fits = () => S.sideMargins(box, fightOpts(o)).every((n, i) => n >= keep[i]);
    const most = (key) => {
      if (fits()) return;
      let lo = 0, hi = 1;
      for (let i = 0; i < 10; i++) {fight[key] = (lo + hi) / 2; if (fits()) lo = fight[key]; else hi = fight[key];}
      fight[key] = lo;
    };
    most("near"); most("low");
  }
  function fightCamera(host) {
    const on = stageEnabled() && !reduced() && !!(view?.state?.combat?.attacks || []).length && view.status !== "finished";
    if (!on) fight.folded = false;
    const want = on && !fight.folded ? 1 : 0, mid = globalThis.CrankHolo?.center?.();
    if (want && mid && stageGeom) fight.pan = {x: mid.x - stageGeom.width / 2, y: mid.y - stageGeom.cy};
    if (reduced() && fight.k) {cancelAnimationFrame(fight.raf); fight.raf = 0; fight.k = 0; fight.to = 0; fitStage(host); return;}
    if (want === fight.to) return;
    fight.to = want; fight.from = fight.k; fight.t0 = performance.now();
    cancelAnimationFrame(fight.raf);
    /* YOUR ROWS GO BACK FIRST (ROB-766). The move makes your board longer or shorter, and its rows are sized from its length: they kept the fight's size and hung
       your piles under the window once the camera was back. So on the way back they are sized for where the camera ends before it sets off; frames move the camera alone. */
    if (!want) {const k = fight.k; fight.k = 0; fitStage(host); fitBoardZones(host); fitCardRows(host); markScrollingZones(host); fight.k = k; fitStage(host);}
    const step = (now) => {
      const t = Math.max(0, Math.min(1, (now - fight.t0) / FIGHT.ms)) /* a frame may be stamped before the move began: under 0 it would overshoot */, e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      fight.k = fight.from + (fight.to - fight.from) * e;
      const h = document.getElementById("cm-board"); if (h && stageEnabled()) {if (t < 1) fitStage(h); else fit();}   /* everything on the stage is fitted once it has stopped */
      fight.raf = t < 1 ? requestAnimationFrame(step) : 0;
    };
    fight.raf = requestAnimationFrame(step);
  }
  /* The player moved the camera mid-fight: what the fight added becomes theirs, and the ease stops. */
  function foldFight() {
    if (!(fight.k > 0) && !fight.raf) return;
    cancelAnimationFrame(fight.raf); fight.raf = 0;
    const o = fightOpts({tilt: cameraTilt(), zoom: camera.zoom}), floor = globalThis.CrankStage?.floorTilt?.(backdropId()) ?? TILT_SEATED;
    camera.tilt = Math.max(0, Math.min(TILT_MAX, TILT_MAX - o.tilt * TILT_MAX / floor)); camera.zoom = Math.max(60, Math.min(CAMERA_MAX, o.zoom)); camera.pan = o.pan || camera.pan;
    fight.k = 0; fight.to = 0; fight.folded = !!(view?.state?.combat?.attacks || []).length;
  }
  /* The optional Coach uses the shared inspection space unless assigned to a drawer module. */
  function dock() {
    const el = document.getElementById("cm-board-coach"), side = document.querySelector("#cm-board .cm-full-side"), host = document.getElementById("cm-board");
    if (!el) return;
    const slot=host?.querySelector(".cm-module-coach-host");
    el.classList.toggle("is-module", !!slot && coach.open);
    el.classList.toggle("is-docked", !!host?.dataset.shell && !slot && coach.open);
    if(slot && coach.open) {if(el.parentElement!==slot)slot.append(el); for(const k of ["--dock-x","--dock-y","--dock-w","--dock-h"]) el.style.removeProperty(k); return;}
    if (host?.dataset.shell === "shared" && el.classList.contains("is-docked")) {
      const h = host.getBoundingClientRect(), top = host.querySelector(".cm-stage-top").getBoundingClientRect().bottom;
      const width = Math.min(320, Math.max(240, innerWidth * .24));
      el.style.setProperty("--dock-x", `${h.right - width}px`);
      el.style.setProperty("--dock-y", `${top}px`);
      el.style.setProperty("--dock-w", `${width}px`);
      el.style.setProperty("--dock-h", `${Math.max(120, h.bottom - top)}px`);
      return;
    }
    if (!side || !host || !el.classList.contains("is-docked")) {for (const k of ["--dock-x", "--dock-y", "--dock-w", "--dock-h"]) el.style.removeProperty(k); return;}
    const s = side.getBoundingClientRect(), h = host.getBoundingClientRect(), top = Math.round(s.bottom + 6);
    el.style.setProperty("--dock-x", `${Math.round(s.left)}px`);
    el.style.setProperty("--dock-y", `${top}px`);
    el.style.setProperty("--dock-w", `${Math.round(s.width)}px`);
    el.style.setProperty("--dock-h", `${Math.max(120, Math.round(h.bottom - 8 - top))}px`);
  }
  /* A zone clips and scrolls only while its cards really overflow it, measured in layout (a tapped card's turn is no overflow): otherwise its cards lie over its edge and the mat's, as on a table (Rob, 2026-10-28). */
  function markScrollingZones(host) {
    for (const zone of host.querySelectorAll(".cm-stage-region .cm-mat-zone.cm-board-field, .cm-stage-region .cm-mat-zone.cm-board-lands")) {
      const need = Math.max(0, ...[...zone.children].map((k) => k.offsetTop + k.offsetHeight));
      zone.classList.toggle("is-scrolling-zone", need > zone.clientHeight + 1);
    }
    /* a row that wraps into more rows than its zone holds scrolls them (its cards are never cut off by a frame that has room) */
    for (const row of host.querySelectorAll(".cm-stage-region .cm-board-cards")) {
      const need = Math.max(0, ...[...row.children].map((k) => k.offsetTop + k.offsetHeight));
      row.classList.toggle("is-scrolling-rows", need > row.clientHeight + 1);
    }
  }
  /* A ROW TOO FULL FOR ITS CARDS OVERLAPS THEM, each over the one before, using their unchanged slot widths and margins
     (EX17: tapping rotates in the same slot; Rob, 2026-10-11: five lands, "cards cutting off on the right side").
     No card is covered past a readable strip of it (READABLE of its width); past that the row scrolls, with a bar to
     scroll it by, rather than cutting its last cards off. */
  const READABLE = .3;
  function overlap(host) {
    for (const row of host.querySelectorAll(".cm-board-cards")) {
      row.style.removeProperty("--lap");
      row.classList.remove("is-scrolling");
      const kids = [...row.children];
      /* A side seat's rows wrap (Full screen's far sides): nothing to overlap. */
      if (row.hasAttribute("data-card-section") || kids.length < 2 || row.closest('.cm-mat[data-fit="side"]')) continue;
      const footprint = (k) => {const cs = getComputedStyle(k); return k.offsetWidth + (parseFloat(cs.marginLeft) || 0) + (parseFloat(cs.marginRight) || 0);};
      const room = row.clientWidth, need = kids.reduce((n, k) => n + footprint(k), 0) + 6 * (kids.length - 1);
      if (need <= room) continue;
      /* The hand keeps its own overlap: its tray is sized to it (the hand tray, item 14). */
      const mat = !row.closest(".cm-board-hand"), lap = (need - room) / (kids.length - 1) + 6;
      const most = mat ? Math.min(...kids.map((k) => k.offsetWidth)) * (1 - READABLE) + 6 : Infinity;
      row.style.setProperty("--lap", `${-Math.ceil(Math.min(lap, most))}px`);
      if (lap > most) row.classList.add("is-scrolling");
    }
  }
  /* The board's and the hand's card sizes on the board, where the CSS reads them (--board-scale, --hand-scale). */
  function applyScales(host = document.getElementById("cm-board")) {
    if (!host) return;
    host.style.setProperty("--board-scale", String(scaleOf("board") / 100));
    host.style.setProperty('--board-scale-min',String(C.cardScaleRange()[0]/100));
    host.style.setProperty("--hand-scale", String(scaleOf("hand") / 100));
  }
  function setScale(scope, v, {live = false} = {}) {
    const n = inRange(v);
    if (scope === "hand") {clearTimeout(handKeep); handLive = live ? v : null;}
    if (!live) keep(SCALE_KEY[scope], n);
    applyScales();
    for (const el of document.querySelectorAll(`#cm-board [data-board-scale="${scope}"]`)) {
      if (Number(el.value) !== n) el.value = String(n);
      el.setAttribute("aria-valuetext", `${n}%`);
      const out = el.parentElement.querySelector("output");
      if (out) out.textContent = `${n}%`;
    }
    const g = document.querySelector(`#cm-board [data-drag="${scope}"]`);
    if (g) g.setAttribute("aria-valuenow", String(n));
    fit();
    return n;
  }
  /* The pane's width (item 15): the tiles grow with it, and past MINI_AT turn to miniatures, so the board is redrawn
     when that line is crossed and only fitted otherwise. */
  function setPane(v) {
    const was = paneWidth() >= MINI_AT, w = Math.min(PANE[1], Math.max(PANE[0], Math.round(v)));
    keep(PANE_KEY, w);
    if (was !== (w >= MINI_AT)) {render(); refocus("pane");}
    else {
      const host = document.getElementById("cm-board");
      if (host) {host.style.setProperty("--stage-left-width", `${w}px`); setDrawerK(host, "pane", w);}
      const g = document.querySelector('#cm-board [data-drag="pane"]');
      if (g) g.setAttribute("aria-valuenow", String(w));
      fit();
    }
    return w;
  }
  function setPanelW(v) {
    const w = Math.min(PANELW[1], Math.max(PANELW[0], Math.round(v)));
    keep(PANELW_KEY, w);
    const host = document.getElementById("cm-board");
    if (host) {host.style.setProperty("--panel-w", `${w}px`); setDrawerK(host, "panel", w);}
    const body = document.querySelector("#cm-board .cm-board-body");
    if (body) body.style.setProperty("--panel-w", `${w}px`);
    const g = document.querySelector('#cm-board [data-drag="panelw"]');
    if (g) g.setAttribute("aria-valuenow", String(w));
    fit();
    return w;
  }
  function setModuleH(id, v) {
    const h = Math.min(MODH[1], Math.max(MODH[0], Math.round(v))), all = moduleHeights();
    all[id] = h; keep(MODH_KEY, JSON.stringify(all));
    for (const m of document.querySelectorAll(`#cm-board .cm-stage-module[data-module="${id}"]`)) {
      m.classList.add("has-height"); m.style.setProperty("--module-h", `${h}px`);
      m.querySelector('[data-drag="modh"]')?.setAttribute("aria-valuenow", String(h));
    }
    return h;
  }
  function clearModuleH(id) {
    const all = moduleHeights(); delete all[id]; keep(MODH_KEY, JSON.stringify(all));
    for (const m of document.querySelectorAll(`#cm-board .cm-stage-module[data-module="${id}"]`)) {m.classList.remove("has-height"); m.style.removeProperty("--module-h");}
  }
  function setDeskW(v) {
    const w = Math.min(DESK[1], Math.max(DESK[0], Math.round(v)));
    keep(DESK_KEY, w);
    for (const c of document.querySelectorAll("#cm-board .cm-action-card")) c.style.setProperty("--desk-card-w", `${w}px`);
    for (const g of document.querySelectorAll('#cm-board [data-drag="deskcard"]')) g.setAttribute("aria-valuenow", String(w));
    return w;
  }
  function setSplit(k, v) {
    const share = Math.min(SPLIT[1], Math.max(SPLIT[0], Math.round(v * 1000) / 1000));
    keep(SPLIT_KEY[k], share);
    const col = document.querySelector(k === "panel" ? "#cm-board .cm-board-panel" : "#cm-board .cm-full-side");
    if (col) col.style.setProperty("--split", `${Math.round(share * 100)}%`);
    const g = document.querySelector(`#cm-board [data-drag="${k}"]`);
    if (g) g.setAttribute("aria-valuenow", String(Math.round(share * 100)));
    fit();
    return share;
  }
  /* A redraw mid-keypress keeps the grip's focus, so the arrow keys go on working. */
  function refocus(kind) {const g = document.querySelector(`#cm-board [data-drag="${kind}"]`); if (g && document.activeElement !== g && !drag) g.focus();}
  function watch() {
    if (observer || typeof ResizeObserver === "undefined") return;
    observer = new ResizeObserver(() => {if (view && document.getElementById("cm-board")) fit();});
    observer.observe(document.getElementById("cm-board"));
  }
  /* THE BOARD IS FITTED AGAIN WHEN A FONT ARRIVES (ROB-782). Its layout is taken from words it measures (the smallest card holds its numbers), and a board drawn before
     the page's own font was there kept what the stand-in font measured until something else fitted it: the first fight, after which the table was not as it had been.
     Only for a font its words are in, and only where it was fitted without it: a browser loads a page's fonts again for a change such as reduced motion, and that
     draws nothing. A fight's move is left to run: everything is fitted when it stops. */
  document.fonts?.addEventListener?.("loadingdone", () => {const host = document.getElementById("cm-board"); if (!fight.raf && view && host && fontsNow(host) !== fontsAt) fit();});

  /* THE PAGE UNDER THE BOARD (WCAG 2.4.3, 2.4.7): the board covers the whole window, so the rail, the skip link and the
     footer under it are inert while it is up -- else Tab walks into controls nobody can see. ☰ is the way to the pages. */
  const SHELL = [".cm-sidebar", ".cm-skip", ".cm-legal"];
  const shellHidden = new WeakMap();
  function shell(covered) {for (const q of SHELL) for (const el of document.querySelectorAll(q)) {
    el.inert = covered;
    if (covered) {if (!shellHidden.has(el)) shellHidden.set(el, el.getAttribute('aria-hidden')); el.setAttribute('aria-hidden', 'true');}
    else if (shellHidden.has(el)) {const was = shellHidden.get(el); if (was === null) el.removeAttribute('aria-hidden'); else el.setAttribute('aria-hidden', was); shellHidden.delete(el);}
  }}

  /* ---- what the lobby hands over ---- */
  C.board = {
    /** The table is playing (or just finished): draw the board in the page, and keep the socket open. `asked` is
        when the page asked for this read of the table (performance.now()). */
    show(t, asked) {
      if (tableId !== t.tableId) {C.board.close(); tableId = t.tableId; view = null; focus = null; away.clear(); chatOpen = false; chatUnread = 0;}
      if (spectating !== (t.spectating === true)) {spectating = t.spectating === true; if (socket) {disconnect(); view = null;}}
      /* What the table has said so far: the last 50 come with the table; the room's chat frames add to them. */
      const written = C.chat.writing();
      C.chat.table(t);
      attached = true;
      /* The table's list of who is away is the truth; the room's "away" frames only say it sooner. What it says
         of each seat (away, its mat) is redrawn when it changes. */
      const said = () => JSON.stringify([[...away], (table && table.seats || []).map((x) => [x.mat, x.color])]);
      const before = said();
      table = t;
      away.clear();
      for (const a of t.away || []) away.set(a.seatId, a.until);
      /* Newest wins, as views do: a read asked before the room's last frame about a seat came may have been answered
         before it, so that frame's word on the seat stands until a read asked after it lands (a read in flight as
         someone dropped would take their flag down for a poll). */
      for (const [seat, w] of awaySaid) if (w.at > asked) heard(seat, w.until);
      if (!document.getElementById("cm-board")) {
        records = null; saidKey = null;
        C.main.innerHTML = `<div class="cm-board" id="cm-board" data-view="${mode}"></div><div class="cm-board-callouts" id="cm-board-callouts" aria-hidden="true"></div><div class="cm-board-plays" id="cm-board-plays" aria-hidden="true"></div><aside class="cm-board-coach" id="cm-board-coach" aria-label="CrankMagic Coach" hidden></aside><p class="cm-sr-only" id="cm-board-said" role="status" aria-live="polite" aria-atomic="true"></p>`;
        chatHere(written);
        draw();
        watch();
      } else {
        chatHere(written);
        /* THE PAGE UNDER AN OPEN BOARD IS RENDERED AGAIN (ROB-700). Choosing a theme, say, renders the page: the table page is left (detach, which takes the
           stage and the watch of the board's size away) and shown again at once, its board still standing. With nothing new to draw the board stayed as it
           stood, without its stage: no landscape under it, its mats drawn over nothing, the action pop-up back at the top of the stage over the other
           players' boards (on a landscape they rise to the top), and no fit when the board changed size, until the next thing the game said. The watch
           is put back as the board is shown, and its first reading of the board's size fits the board and puts the stage back under it, before the
           page is next painted. (Between the two the stage's place keeps its word that it is a landscape: crankmagic-stage.js, unmount.) */
        if (said() !== before) draw();
        watch();
      }
      shell(true);
      if (!socket && status !== "reconnecting") connect();
      prefer();
    },
    /** Whether the board is what this table's page should show. */
    wants(t) {return t.phase === "playing" || (t.tableId === tableId && !!view);},
    /** The table page is left, the game is not (item 19): the board's page goes, its socket and the room's last view
        stay, and the rail says a game is on. */
    detach() {
      attached = false;
      controlPeek(null); controlInspection = null;
      shell(false);
      if (audio) audio.stopBgm(400);
      globalThis.CrankStage?.unmount(); if (observer) {observer.disconnect(); observer = null;} peek(null); setMatMax(false); leaveFullscreen();
      confirmEnd = false; historyOpen = false; stepsOpen = false; alsoOpen = false; showing = null; held = null;
      coach.open = false; coach.asked += 1; coach.typing = false;
      calloutQueue = []; clearTimeout(calloutTimer); calloutTimer = null;
      C.chat.away();
      gameChip();
    },
    /** A game of yours that is on: {tableId, turn}, or null. Play opens it. */
    live() {return tableId && view && view.status !== "finished" ? {tableId, turn: view.state.turn,
      seats: players().map((p,i) => ({seatId: view.seats[i]?.seatId || p.playerId, name:p.name,
        life:p.health?.life ?? null,
        commanders:[...new Set(["Command","Battlefield","Graveyard","Exile"].flatMap(z => p.zones[z]?.cards || []).filter(c=>c.commander && c.name).map(c=>c.name))]}))} : null;},
    /** The game the board holds, on or just over, for a report to name (Send feedback, CrankFeedback@1): the table, the match,
        the turn and step, your seat's name, the decision being asked, the last public history line and the board's view --
        never a card of anyone's hand -- or null. */
    held() {
      if (!(tableId && view && view.matchId)) return null;
      const stepName = (STEPS[stepAt(view.state.phase)] || [])[0], me = players()[view.seat] || {};
      return {tableId, matchId: view.matchId, turn: view.state.turn, over: view.status === "finished", step: stepName, seat: me.name,
        decisionId: view.decision ? view.decision.id : undefined, lastLine: ((view.history || []).at(-1) || {}).text, view: phone() ? "Phone" : (VIEWS.find(([k]) => k === mode) || [])[2]};
    },
    /** What a room view means for your record: {outcome, reason}, or null while the game goes on for you. */
    outcomeOf,
    /** The picture the board draws for a card by its name: the library's record, else the shipped card records'. */
    pictureOf,
    close() {
      resultEpoch += 1;
      attached = false;
      shell(false);
      if (audio) audio.stopBgm(400);
      disconnect(); globalThis.CrankStage?.unmount(); if (observer) {observer.disconnect(); observer = null;}
      document.getElementById("cm-game-on")?.remove();
      choiceFlow=null;flowPaused=false;popupDrawers=null;lastFlow=null;manaSwap=null;pay=null;keepPay=null;flowReturn=null;inspection = null; inspectionFrom = null; stackSelected = null; tableId = null; view = null; table = null; confirmEnd = false; selected = null; hover = null; showing = null; held = null;
      historyOpen = false; historyFilter = ""; stepsOpen = false; panelOpen = false; skipping = null; records = null;
      coachInput=null;coachGate={key:null,available:false};coach.open = false; coach.thread = []; coach.typing = false; coach.asked += 1; peek(null); setMatMax(false); leaveFullscreen();
    },
  };

  /* ---- actions ---- */
  const tableApi = () => C.tableApi;
  function option(index) {
    if (blocking()) return draftBlock(index);
    const d = view.decision;
    if (!d || sending) return;
    if (!d.options.some(o => o.index === index)) return;
    if(d.kind==="priority"){const o=d.options.find(o=>o.index===index);if(!["pass","resolve-all","undo-mana","undo-land","undo-play"].includes(o.act))return beginChoice(o.cardId,o.act);}
    draftRevision = view.revision;
    targetReviewing=false;
    actionsShut = false; openModuleDrawer("actions"); alsoOpen = false;
    if (["one", "boolean", "index"].includes(d.mode)) {
      picked = [index];
      const o = d.options.find(o => o.index === index);
      if (d.kind === "priority") actionCard = o.cardId ?? null;
      if (!phone() && o.cardId !== undefined && findCard(o.cardId)?.name) inspection = {id:String(o.cardId),kind:"card",matchId:view.matchId,automatic:true};
      showing = null; held = null; peek(null); draw(); return;
    }
    if (d.mode === "many") {
      if (picked.includes(index)) picked = picked.filter((i) => i !== index);
      else {
        const key = d.exclusiveBy && d.options[index][d.exclusiveBy];
        if (key !== undefined && key !== null) picked = picked.filter((i) => d.options[i][d.exclusiveBy] !== key);
        if (d.max === 1) picked = [];
        picked.push(index);
      }
    } else if (d.mode === "order") {
      /* a single option was placed for the player (decision()): it stays; any other chosen row comes out on a second press */
      if (!picked.includes(index)) picked.push(index);
      else if (d.options.length > 1) picked = picked.filter((i) => i !== index);
    }
    draw();
  }
  actions["board-option"] = (el) => option(Number(el.dataset.index));
  /* All mine (ROB-702; proliferateGroups): every permanent of yours on offer picked, kept beside what else you picked; with all of
     them picked already, taken back out. Then Confirm, as ever. */
  actions["board-all-mine"] = () => {
    const d = view?.decision;
    if (!d || sending || !proliferating(d)) return;
    const mine = mineToPick(d);
    if (!mine.length) return;
    picked = mine.every((i) => picked.includes(i)) ? picked.filter((i) => !mine.includes(i)) : [...new Set([...picked, ...mine])].slice(0, d.max);
    draftRevision = view.revision;
    draw();
  };
  /* All theirs (proliferateGroups): the same for one opponent's section, named by its data-owner. */
  actions["board-all-theirs"] = (el) => {
    const d = view?.decision;
    if (!d || sending || !proliferating(d)) return;
    const theirs = theirsToPick(d, el?.dataset?.owner);
    if (!theirs.length) return;
    picked = theirs.every((i) => picked.includes(i)) ? picked.filter((i) => !theirs.includes(i)) : [...new Set([...picked, ...theirs])].slice(0, d.max);
    draftRevision = view.revision;
    draw();
  };
  actions['board-flow-choice'] = el => {
    if(!choiceFlow || sending || Number(el.dataset.revision)!==view.revision || el.dataset.choice!==view.decision.id || el.dataset.match!==view.matchId)return;
    const node=CrankChoiceFlow.step(choiceFlow).choices[Number(el.dataset.flowChoice)];
    if(!node)return;
    allAt=null;allAsk=false;
    choiceFlow=CrankChoiceFlow.select(choiceFlow,node.id);aimFlow();draw();askPayment();
  };
  /* "All remaining" on a row (ROB-702): that target picked, as its row would pick it, and remembered as all of them; the review
     says so and Confirm asks once more. */
  actions['board-flow-all'] = el => {
    if(!choiceFlow || sending || Number(el.dataset.revision)!==view.revision || el.dataset.choice!==view.decision.id || el.dataset.match!==view.matchId)return;
    const node=CrankChoiceFlow.step(choiceFlow).choices[Number(el.dataset.flowChoice)];
    if(!node || node.indices.length!==1 || view.decision.options.find(o=>o.index===node.indices[0])?.allRemaining!==true)return;
    choiceFlow=CrankChoiceFlow.select(choiceFlow,node.id);
    allAt={choice:view.decision.id,revision:view.revision,index:node.indices[0],label:node.label};allAsk=false;
    aimFlow();draw();
  };
  actions['board-flow-all-confirm'] = el => {
    if(!choiceFlow || sending || !allAsk || (el && (Number(el.dataset.revision)!==view.revision || el.dataset.choice!==view.decision.id || el.dataset.match!==view.matchId)))return;
    const answer=CrankChoiceFlow.answer(choiceFlow,flowContext());
    if(!answer || !allChosen(view.decision,CrankChoiceFlow.step(choiceFlow)))return;
    allAsk=false;
    send({...answer,allRemaining:true});
  };
  /* Cancel on the are-you-sure: back to the list of targets, nothing assigned. */
  actions['board-flow-all-cancel'] = () => {
    if(sending)return;
    allAt=null;allAsk=false;flowAim=null;choiceFlow=null;draw();
    document.querySelector('#cm-board-decision .cm-flow-option')?.focus({preventScroll:true});
  };
  /* ROB-711: the way chosen for a trigger's copies -- Send all to one, or Choose each (today's list) -- kept while they are asked. */
  actions['board-flow-path'] = el => {
    const d=view?.decision;
    if(sending || !d || el?.dataset?.choice!==d.id || !['all','each'].includes(el.dataset.path))return;
    /* ROB-712: for one action's own slots, the way rides on this cast's flow. */
    if(!trigBatch(d)){
      const m=choiceFlow ? multiSlots(CrankChoiceFlow.step(choiceFlow)) : null;
      if(!m || !m.first || !m.same.size)return;
      choiceFlow={...choiceFlow,way:el.dataset.path};
      draw();document.querySelector('#cm-board-decision .cm-flow-option, #cm-board-decision .cm-flow-group-head')?.focus({preventScroll:true});
      return;
    }
    trigPath={key:trigKey(d),path:el.dataset.path};allAt=null;allAsk=false;
    draw();document.querySelector('#cm-board-decision .cm-flow-option, #cm-board-decision .cm-flow-group-head')?.focus({preventScroll:true});
  };
  /* Back to the two ways, from a list with nothing picked. */
  actions['board-flow-paths'] = () => {
    if(sending)return;
    trigPath=null;allAt=null;allAsk=false;
    draw();document.querySelector('#cm-board-decision .cm-flow-path')?.focus({preventScroll:true});
  };
  /* Send all to one: the recipient picked for every copy, as All remaining picks it, and the review's Confirm sends them all at
     once -- no are-you-sure, the way was chosen up front (Rob: "I want to be able to press 2"). */
  actions['board-flow-one'] = el => {
    /* ROB-712: one action's slots -- the recipient picked for every slot, layer by layer, and the review shown; Back undoes them
       together (board-flow-back). */
    if(choiceFlow && !sending && view?.decision && !trigBatch(view.decision) && choiceFlow.way==='all'){
      if(Number(el.dataset.revision)!==view.revision || el.dataset.choice!==view.decision.id || el.dataset.match!==view.matchId)return;
      const step=CrankChoiceFlow.step(choiceFlow),m=multiSlots(step),node=step.choices[Number(el.dataset.flowChoice)];
      if(!m || !m.first || !node || !m.same.has(JSON.stringify(node.value)))return;
      const oneAt=choiceFlow.selections.length;let f=choiceFlow;
      for(;;){const s=CrankChoiceFlow.step(f);if(s.status!=='choose')break;const c=s.choices.find(x=>slotKey(x) && sameValue(x.value,node.value));if(!c)break;f=CrankChoiceFlow.select(f,c.id);}
      choiceFlow={...f,oneAt,oneEnd:f.selections.length};
      draw();document.querySelector('[data-action=board-flow-confirm], #cm-board-decision .cm-flow-option')?.focus({preventScroll:true});
      askPayment();return;
    }
    if(!choiceFlow || sending || Number(el.dataset.revision)!==view.revision || el.dataset.choice!==view.decision.id || el.dataset.match!==view.matchId || trigWay(view.decision)!=='all')return;
    const node=CrankChoiceFlow.step(choiceFlow).choices[Number(el.dataset.flowChoice)];
    if(!node || node.indices.length!==1 || view.decision.options.find(o=>o.index===node.indices[0])?.allRemaining!==true)return;
    choiceFlow=CrankChoiceFlow.select(choiceFlow,node.id);
    allAt={choice:view.decision.id,revision:view.revision,index:node.indices[0],label:node.label,direct:true};allAsk=false;
    draw();document.querySelector('[data-action=board-flow-confirm]')?.focus({preventScroll:true});
  };
  /* A player's name row: their recipients folded away, or back (trigShut), for every copy of this trigger. */
  actions['board-flow-group'] = el => {
    const key=groupKey(view?.decision),id=el?.dataset?.owner;
    if(!key || id===undefined)return;
    if(!trigShut || trigShut.key!==key)trigShut={key,ids:new Set()};
    if(trigShut.ids.has(id))trigShut.ids.delete(id);else trigShut.ids.add(id);
    draw();document.querySelector(`#cm-board-decision .cm-flow-group-head[data-owner="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
  };
  actions['board-flow-back'] = () => {if(choiceFlow && !sending){allAt=null;allAsk=false;flowAim=null;
    /* ROB-712: back from a way chosen for one action's slots, to the two ways; back from Send all to one's pick, to its list. */
    const m=choiceFlow.way ? multiSlots(CrankChoiceFlow.step(choiceFlow)) : null;
    if(m?.first && m.same.size){const {way,...rest}=choiceFlow;choiceFlow=rest;draw();return;}
    if(Number.isInteger(choiceFlow.oneAt) && choiceFlow.selections.length===choiceFlow.oneEnd){const {oneAt,oneEnd,...rest}=choiceFlow;choiceFlow={...rest,selections:rest.selections.slice(0,oneAt)};draw();return;}
    choiceFlow=CrankChoiceFlow.back(choiceFlow);draw();}};
  actions['board-flow-confirm'] = el => {
    const p=!choiceFlow && !sending ? payNow(view?.decision) : null;
    if(p){
      if(p.left || (el && (Number(el.dataset.revision)!==view.revision || el.dataset.choice!==view.decision.id || el.dataset.match!==view.matchId)))return;
      keepPay=null;send({indices:p.indices});return;
    }
    if(!choiceFlow || sending || (el && (Number(el.dataset.revision)!==view.revision || el.dataset.choice!==view.decision.id || el.dataset.match!==view.matchId)))return;
    const answer=CrankChoiceFlow.answer(choiceFlow,flowContext());
    if(!answer)return;
    /* Send all to one (ROB-711): the way was chosen up front, so Confirm sends them all, with no are-you-sure. */
    if(allChosen(view.decision,CrankChoiceFlow.step(choiceFlow))?.direct){send(Object.assign({},answer,{allRemaining:true}));return;}
    if(allChosen(view.decision,CrankChoiceFlow.step(choiceFlow))){allAsk=true;draw();document.querySelector('[data-action=board-flow-all-confirm]')?.focus({preventScroll:true});return;}
    if(view.decision.kind==='priority'){const spell=swapSpell(view.decision);lastFlow=spell?{...spell,match:view.matchId,trail:CrankChoiceFlow.step(choiceFlow).trail}:null;}
    /* Mana tapped for the spell being replaced, or a question that tap asked, leaves the swap as it is: Cast is still to come. */
    if(view.decision.kind==='priority' && view.decision.options.find(o=>o.index===answer.indices[0])?.act!=='activate-mana')endSwap();
    send(answer);
  };
  /* Replace: the cast is not paid this way. Not yet sent, the pop-up just closes; the room's payment question for it is backed out of
     (`cancel.way` "back-out": nothing was tapped, the card stays where it was, priority stays yours). Then the player taps what they
     want, and Cast takes the same cast again with its picks (swapBar). */
  actions['board-flow-swap'] = el => {
    const d=view?.decision,p=choiceFlow?null:payNow(d);
    if((!choiceFlow && !p) || sending || !d || el.dataset.swapKey!==`${d.id}:${view.revision}`)return;
    /* What else could pay in its place, listed under its row (payOthers); with nothing to list, or "Tap by hand" chosen, the table. */
    if(p && !el.dataset.hand && p.others(el.dataset.type).length){
      pay.open=pay.open===el.dataset.type?null:el.dataset.type;draw();
      const list=document.querySelector('#cm-board-decision .cm-pay-others');list?.scrollIntoView({block:'nearest'});list?.querySelector('button')?.focus({preventScroll:true});
      return;
    }
    const spell=swapSpell(d),left=(p ? p.items : offerPay(d,CrankChoiceFlow.step(choiceFlow))?.items || []).map(x=>x.id).filter(id=>id!==null && id!==Number(el.dataset.source));
    if(!spell)return;
    if(d.kind!=='priority' && (!socket || socket.readyState!==1)){C.notice("The board is reconnecting; try again in a moment.", true);return;}
    manaSwap={cardId:spell.cardId,act:spell.act,selections:spell.selections.filter(id=>!/^(mana-|payment)/.test(pickKey(id))),match:view.matchId,
      name:findCard(spell.cardId)?.name || 'your spell',source:findCard(Number(el.dataset.source))?.name || 'that source',mana:el.dataset.mana || '',keep:left};
    /* The battlefield is the player's now: the Actions drawer, open, lies over the left end of their own mat, where the lands are
       (3D and Focus at laptop sizes). Tucked away for the swap -- also in what the pop-up put aside (popupDrawers) -- not remembered
       as shut, and back when it ends (endSwap). */
    if(!phone() && (popupDrawers ? popupDrawers.left : stageRail)){stageRail=false;if(popupDrawers)popupDrawers.left=false;manaSwap.railWas=true;}
    choiceFlow=null;picked=[];amounts=[];draftRevision=null;targetReviewing=false;
    if(d.kind==='priority'){actionCard=null;inspection=null;draw();}
    else cancelQuestion();
    say(`Tap the mana you want on your battlefield, then press ${manaSwap.act==='cast'?'Cast':'Activate'} ${manaSwap.name}.`);
  };
  actions['board-swap-continue'] = () => {
    const s=manaSwap,d=view?.decision;
    if(!s || sending || choiceFlow || d?.kind!=='priority' || s.match!==view.matchId)return;
    /* The drawer comes back before the flow opens, so the pop-up puts it aside and returns it like any other. */
    const railWas=s.railWas;if(railWas){stageRail=true;s.railWas=false;}
    /* Its modes and targets, picked again for the player as far as they are still offered; the first that is not stops there. */
    if(!pickAgain(s.cardId,s.act,s.selections)){if(railWas){stageRail=false;s.railWas=true;}C.notice(`${s.name} can't be ${s.act==='cast'?'cast':'activated'} with the mana you have now.`,true);return;}
    endSwap();
    /* The sources that were not replaced still pay (payNow), if the room asks. */
    keepPay={match:view.matchId,cardId:s.cardId,ids:s.keep || []};
    /* Nothing left to pick and no source still to tap (the pool pays it all, or the room asks next): sent, as the button says. A
       pick no longer offered, or a source tapped besides, is shown on the confirm screen, where its row can be replaced again. */
    const st=CrankChoiceFlow.step(choiceFlow);
    if(st.status==='confirm' && !st.trail.some(n=>n.kind==='mana-source'))return actions['board-flow-confirm']();
    draw();
  };
  actions['board-history-size'] = el => {
    const where = el?.dataset?.historyWhere || 'module';
    historyTextOpen = historyTextOpen === where ? false : where;
    draw();
    document.querySelector(historyTextOpen ? '[data-history-text]' : `.cm-history-aa[data-history-where="${where}"]`)?.focus({preventScroll:true});
  };
  /* Replace, answered: that way is the payment now, the rest of it as it was. */
  actions['board-pay-with'] = el => {
    const d=view?.decision,p=choiceFlow || sending ? null : payNow(d),to=Number(el.dataset.to);
    if(!p || el.dataset.swapKey!==`${d.id}:${view.revision}` || !d.options.some(o=>o.index===to))return;
    if(p.units){const out=p.left ? -1 : picked.findLastIndex(i=>d.options.find(o=>o.index===i)?.label===pay.open);if(!p.left && out<0)return;if(p.left)picked=[...picked,to];else picked=picked.map((i,k)=>k===out?to:i);}
    else pay.way=to;
    pay.open=null;draw();document.querySelector('[data-action=board-flow-confirm]')?.focus({preventScroll:true});
  };
  /* Back, from the payment to the pick before it: nothing was paid, so the cast is backed out and its last pick asked again. */
  actions['board-pay-back'] = () => {
    const d=view?.decision,cast=d && payCast(d);
    if(sending || !cast?.selections.length || d.cancel?.way!=='back-out')return;
    flowReturn={match:view.matchId,cardId:cast.cardId,act:cast.act,selections:cast.selections.slice(0,-1)};
    cancelQuestion();if(!sending)flowReturn=null;
  };
  actions['board-swap-cancel'] = () => {if(manaSwap){endSwap();draw();}};
  actions['board-flow-cancel'] = () => {
    if(sending)return;
    choiceFlow=null;allAt=null;allAsk=false;picked=[];amounts=[];draftRevision=null;targetReviewing=false;if(blocking()){blockResult=null;}
    /* Your own cast or activation, stopped by the room to ask its targets or payment (`cancel.way` "back-out"): Cancel ends it there
       and then, the card back where it was and priority yours again -- no Resume (ROB-205). An action not yet sent ends here, as ever. */
    if(view.decision.kind!=='priority' && view.decision.cancel?.way==='back-out'){cancelQuestion();return;}
    /* The legend rule, with a choice of yours to go back to (`cancel.way` "rewind"): Cancel goes back to it there and then. */
    if(view.decision.kind!=='priority' && view.decision.cancel?.way==='rewind'){cancelQuestion();return;}
    if(view.decision.kind==='priority'){actionCard=null;inspection=null;}else flowPaused=true;
    draw();if(view.decision.kind==='priority')C.focusFind(flowFrom)?.focus({preventScroll:true});else document.querySelector('[data-action=board-flow-resume]')?.focus({preventScroll:true});
  };
  actions['board-flow-resume'] = () => {flowPaused=false;draw();};
  actions['board-cancel-confirm'] = el => {if(el?.dataset?.choice===view?.decision?.id && view.decision.cancel?.way==='confirm')cancelQuestion();};
  /* Back a step (game/room/room.mjs, stepBack): every seat's view moves; a refusal comes back with why, as a cancel's does. */
  actions['board-step-back'] = el => {
    if (el?.dataset?.choice !== view?.decision?.id || !view.decision.stepBack) return;
    if (!socket || socket.readyState !== 1) {C.notice("The board is reconnecting; try again in a moment.", true); return;}
    if (sending) return;
    choiceFlow=null;picked=[];amounts=[];draftRevision=null;actionCard=null;flowPaused=false;skipping=null;
    sending = true;
    socket.send(JSON.stringify({type: "step-back", choiceId: view.decision.id}));
    draw();
  };
  /* The question canceled at the table (game/room/room.mjs, cancel): every seat's view moves; a refusal comes back with why. */
  function cancelQuestion() {
    if (!socket || socket.readyState !== 1) {C.notice("The board is reconnecting; try again in a moment.", true); return;}
    if (!view?.decision || sending) return;
    sending = true;
    socket.send(JSON.stringify({type: "cancel", choiceId: view.decision.id}));
    draw();
  }
  /* A stack's click takes one, or puts back what was taken from it; its number sets how many. Each is picked as a single
     option is: one question's one, and in many, the room's exclusive options and its most. */
  function setSame(ids, want) {
    const d = view && view.decision;
    if (!d || sending || d.mode !== "many" || !ids.every((i) => d.options.some((o) => o.index === i))) return;
    draftRevision = view.revision;
    actionsShut = false; openModuleDrawer("actions"); alsoOpen = false;
    want = Math.max(0, Math.min(Math.floor(want) || 0, ids.length));
    let have = ids.filter((i) => picked.includes(i));
    while (have.length > want) {const i = have.pop(); picked = picked.filter((x) => x !== i);}
    for (const i of ids) {
      if (have.length >= want) break;
      if (picked.includes(i)) continue;
      const key = d.exclusiveBy && d.options[i][d.exclusiveBy];
      if (key !== undefined && key !== null) picked = picked.filter((x) => d.options[x][d.exclusiveBy] !== key);
      if (d.max === 1) picked = [];
      if (picked.length >= d.max) break;
      picked.push(i);
      have = ids.filter((x) => picked.includes(x));
    }
    draw();
  }
  actions["board-option-same"] = (el) => {
    const d = view && view.decision, ids = String(el.dataset.same).split(",").map(Number);
    if (!d) return;
    if (d.mode !== "many") return option(ids[0]);
    setSame(ids, ids.some((i) => picked.includes(i)) ? 0 : 1);
  };
  actions["board-combat-inspect"] = el => {
    const c = findCard(Number(el.dataset.card)) || combatCard(Number(el.dataset.card));
    if (!c) return;
    const shown = {...c, name: c.faceDown ? null : c.name};
    C.modal(combatName(c), `<p>Object #${c.cardId}${c.power !== null && c.power !== undefined ? ` · ${e(c.power)}/${e(c.toughness)}` : ""}</p>
      <div class="cm-board-zoom">${card(shown, {where: "zoom", action: "close"})}</div><div class="cm-form-footer">${b("Close", "close", {}, true)}</div>`);
  };
  /* A card opened to be read is put away by a press beside it, so it never holds an open question out of reach (ROB-736, B13).
     Only the card view: every other dialog keeps what was typed into it. */
  document.addEventListener("click", (event) => {
    const d = event.target;
    if (d?.id !== "cm-dialog" || !d.open || !d.querySelector(".cm-board-zoom")) return;
    const r = d.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) d.close();
  });
  /* WHILE A QUESTION IS UP one click on the top card of a graveyard, or of exile, shows it large, over the pile, so the second press of a double click lands on
     that: it is the pile's all the same, and opens its list (ROB-771). */
  let pileRead = null;
  document.addEventListener("click", (event) => {
    const from = pileRead; pileRead = null;
    if (!from || !(event.timeStamp - from.at < 500) || Math.hypot(event.clientX - from.x, event.clientY - from.y) > 6) return;
    const d = document.getElementById("cm-dialog");
    if (!d?.open || !d.querySelector(".cm-board-zoom")) return;
    event.preventDefault(); event.stopImmediatePropagation(); cardDoubleHandled = true;
    d.close(); openPileList(from.seat, from.zone);
  }, true);
  /* The first click is read-only, so a native second click never waits on a timer. */
  let firstCardClick = null,cardDoubleHandled=false;
  document.addEventListener("pointerdown",()=>{cardDoubleHandled=false;},true);
  function useCard(id) {
    if(!view?.decision || sending)return;
    const opts=optionsFor(id).filter(o=>!['undo-land','undo-play','undo-mana'].includes(o.act));
    if(opts.length===1)return option(opts[0].index);
    if(opts.length>1)return zoom(id);
  }
  actions["board-card"] = (el,event) => {
    if(!view)return;
    const id=Number(el.dataset.card),origin={id,revision:Number(el.dataset.cardRevision),choice:el.dataset.cardChoice,match:el.dataset.cardMatch};
    if(origin.revision!==view.revision || origin.choice!==(view.decision?.id || '') || origin.match!==view.matchId)return;
    if(attacking()?.options.some(o=>o.cardId===id)) {
      if(event?.detail>=2)return;
      /* sent at the selected target: brought back; sent elsewhere: moved here; not sent: sent here */
      const at=attackChosen(view.decision).find(o=>o.cardId===id);
      if(at && attackKey(at)===attackState(view.decision).target)attackBack(id);else attackSend(id);
      return;
    }
    /* A GRAVEYARD OPENS AS A LIST (ROB-771), and so does exile (ROB-780): its double click, and one tap where there is no second button and no hover. */
    const heap=el.closest(LISTED_PILES),listed=heap?.closest('.cm-mat[data-seat]');
    if(listed && (event?.detail>=2 || lastPress?.type==='touch')) {cardDoubleHandled=event.detail>=2;closeCardMenu(false);openPileList(Number(listed.dataset.seat),pileZone(heap.dataset.zone));return;}
    if(event?.detail>=2) {
      cardDoubleHandled=true;closeCardMenu(false);
      if(!firstCardClick || Object.keys(origin).some(k=>origin[k]!==firstCardClick[k]))return;
      const members=String(el.dataset.landMembers || '').split(',').filter(Boolean).map(Number);
      const next=members.length?members.map(findCard).find(c=>c && !c.tapped):null;
      if(members.length && !next)return;
      const activeId=next?.cardId ?? id,c=findCard(activeId),opts=optionsFor(activeId);
      if(!c || sending)return;
      if(c.tapped) {const untap=opts.find(o=>o.act==='undo-mana');if(untap)return bindOffer(offerData(untap));}
      const mana=opts.filter(o=>o.act==='activate-mana');
      if(!c.tapped && mana.length===1)return bindOffer(offerData(mana[0]));
      return useCard(activeId);
    }
    if(listed && decisionPopup())pileRead={seat:Number(listed.dataset.seat),zone:pileZone(heap.dataset.zone),x:event?.clientX,y:event?.clientY,at:event?.timeStamp};
    firstCardClick=origin;
    openCardMenu(id,el,el,String(el.dataset.landMembers || '').split(',').filter(Boolean).map(Number));
  };
  actions["board-card-menu-open"] = el => {const id = Number(el.dataset.card), at = el.closest(".cm-card-slot")?.querySelector(".cm-bcard") || el; openCardMenu(id, at);};
  actions["board-offered-undo"] = el => {
    if(!el?.dataset || !['undo-play','undo-land'].includes(el.dataset.act))return;
    bindOffer(el.dataset);
  };
  actions["board-choose"] = (el) => el.dataset.group ? beginChoice(null,el.dataset.act,el.dataset.group) : zoom(Number(el.dataset.card));
  document.addEventListener('dblclick',event=>{
    if(cardDoubleHandled){cardDoubleHandled=false;return;}
    if(event.defaultPrevented || event.ctrlKey || event.metaKey || event.target.closest?.('.cm-bcard,button,a,input,select,textarea,[role=separator],#cm-card-menu'))return;
    const mat=event.target.closest?.('#cm-board .cm-mat[data-seat],#cm-board .cm-stage-slot[data-seat],#cm-board .cm-flat-rear[data-seat]');if(!mat || !view)return;
    /* On a pile's count, as on its card (ROB-780): its list, not that player's board brought to the front. */
    const heap=event.target.closest(LISTED_PILES);if(heap?.querySelector('.cm-bcard[data-card]'))return openPileList(Number(heap.closest('.cm-mat').dataset.seat),pileZone(heap.dataset.zone));
    const seat=Number(mat.dataset.seat);focus=seat;
    if(isYou(seat) && mode==='focus')focus=view.seat;
    draw();
  });
  /* THE ATTACK POP-UP'S PRESSES (attackDecision, above): picks only, nothing sent until Confirm. A target is selected and stays
     selected; a creature pressed in the row (or on the table) is sent at it, taking back any other pick of that creature, so a
     creature goes to one target at most; a sent one pressed comes back. All at one player picks, for every creature that may
     attack them, its option there, keeping every other creature's pick; None clears them. */
  const attacking = () => {const d = view?.decision; return d && String(d.id).startsWith("declare-attackers:") && !sending ? d : null;};
  actions["board-attack-target"] = (el) => {
    const d = attacking(), key = el.dataset.target;
    if (!d || !d.options.some((o) => attackKey(o) === key)) return;
    const ui = attackState(d);
    ui.target = key; ui.open.add(Number(key.split(":")[0]));
    draw();
  };
  actions["board-attack-fold"] = (el) => {
    const d = attacking(), p = Number(el.dataset.defender);
    if (!d) return;
    const ui = attackState(d);
    if (ui.open.has(p)) ui.open.delete(p); else ui.open.add(p);
    draw();
  };
  function attackSend(cardId) {
    const d = attacking();
    if (!d || !d.options.some((o) => o.cardId === cardId)) return false;
    const ui = attackState(d), o = ui.target ? attackOptionFor(d, cardId, ui.target) : null;
    if (!o) {const why = `${attackName(cardId)} can't attack ${ui.target ? attackTargetName(ui.target) : "that"}. Choose another target above.`; say(why); C.notice(why); return true;}
    picked = [...picked.filter((i) => d.options.find((x) => x.index === i)?.cardId !== cardId), o.index];
    draftRevision = view.revision;
    draw();
    return true;
  }
  function attackBack(cardId) {
    const d = attacking();
    if (!d) return;
    picked = picked.filter((i) => d.options.find((x) => x.index === i)?.cardId !== cardId);
    draw();
  }
  actions["board-attack-send"] = (el) => attackSend(Number(el.dataset.card));
  actions["board-attack-back"] = (el) => attackBack(Number(el.dataset.card));
  actions["board-attack-all"] = (el) => {
    const d = attacking();
    if (!d) return;
    const at = d.options.filter((o) => o.defenderId === Number(el.dataset.defender) && o.planeswalkerId === undefined && o.battleId === undefined);
    const creatures = new Set(at.map((o) => o.cardId));
    picked = [...picked.filter((i) => !creatures.has(d.options.find((x) => x.index === i)?.cardId)), ...at.map((o) => o.index)];
    draw();
  };
  actions["board-attack-none"] = () => {
    if (!attacking()) return;
    picked = [];
    draw();
  };
  actions["board-zoom-open"] = (el) => inspect(el.dataset.card);
  actions["board-inspect"] = el => inspect(el.dataset.ref, el.dataset.kind || "card");
  actions["board-history-earlier"] = () => loadEarlier();
  actions["board-history-cards"] = (el) => {const seq = Number(el.dataset.seq); if (!revealOpen.delete(seq)) revealOpen.add(seq); draw(); document.querySelector(`[data-action=board-history-cards][data-seq="${seq}"]`)?.focus({preventScroll: true});};
  /* Scrolling to the end of a History list asks for the lines before it, as a press on "Load earlier" does. */
  document.addEventListener("scroll", (event) => {
    const t = event.target;
    if (t?.matches?.(".cm-history-list, .cm-history-whole") && t.scrollHeight - t.scrollTop - t.clientHeight < 80) loadEarlier();
  }, true);
  actions["board-inspect-close"] = () => {inspection = null; draw(); C.focusFind(inspectionFrom)?.focus({preventScroll:true}); inspectionFrom = null;};
  actions['board-opening-hand'] = el => {
    const d = view?.decision, index = Number(el.dataset.index);
    if (!sending && /^mulligan:/.test(d?.id || '') && d.options.some(o => o.index === index)) send({indices:[index]});
  };
  actions["board-actions-open"] = () => {stageRail = true; keep(RAIL_KEY, "open"); actionsShut = false; draw(); document.querySelector("[data-action=board-actions-toggle]")?.focus({preventScroll:true});};
  actions["board-actions-toggle"] = () => {actionsShut = !actionsShut; draw();};
  actions["board-life-toggle"] = () => {lifeShut = !lifeShut; try {localStorage.setItem("cm-board-life-shut", lifeShut ? "1" : "0");} catch {/* page only */} draw(); document.querySelector("[data-action=board-life-toggle]")?.focus({preventScroll: true});};
  actions["board-pass"] = () => {
    const d = view && view.decision;
    if (!d || d.kind !== "priority") return;
    const pass = d.options.find((o) => o.label === "Pass priority");
    if (pass) send({indices: [pass.index]});
  };
  actions["board-resolve-all"] = () => {
    const o = view && resolveAllOption();
    if (o && !sending) send({indices: [o.index]});
  };
  actions["board-went-close"] = () => {wentBy = null; clearTimeout(wentTimer); draw();};
  actions["board-draw"] = () => {
    const d = view && view.decision;
    if (d && d.kind === "draw" && !sending) send({indices: [d.options[0].index]});
  };
  actions["board-skip"] = () => {
    if (!view || view.status === "finished") return;
    if (!isYou(view.state.turnPlayerId)) {
      if (yieldPending || !yieldReady || sending || view.continuing || !socket || socket.readyState !== 1 || (!view.mayYield && !view.yielding)) return;
      yieldPending = {on: view.yielding !== true, matchId: view.matchId, turn: view.state.turn};
      socket.send(JSON.stringify({type: "yield", on: yieldPending.on}));
      draw();
      return;
    }
    skipping = skipping === null ? view.state.turn : null;
    if (skipping !== null) skip();
    draw();
  };
  actions["board-block-attacker"] = el => {const id=Number(el.dataset.attacker);if(!blocking() || !ownBlockAttacks().some(a=>a.attacker===id))return;blockAttacker=id;actionsShut=false;if(phone())stageRail=true;openModuleDrawer('actions');draw();};
  actions["board-send-blockers"] = el => {if(Number(el?.dataset?.revision)===view?.revision && el.dataset.choice===view?.decision?.id && el.dataset.match===view?.matchId && canSendBlocks())actions["board-confirm"]();};
  actions["board-combat-scroll"] = el => {const row=document.querySelector('.cm-r4-combat:not(.is-draft) .cm-combat-groups'),tile=row?.querySelector('.cm-combat-row');if(row&&tile)row.scrollBy({left:Number(el.dataset.by)*(tile.getBoundingClientRect().width+8),behavior:reduced()?'instant':'smooth'});};
  actions["board-block-select"] = el => {if (!blocking() || sending) return; blockSelected = Number(el.dataset.blockObject); draw();};
  actions["board-block-pair"] = el => draftBlock(Number(el.dataset.index));
  /* Clear: the player's own, named press that takes every drafted block off (shown only while one is drafted). It sends nothing. */
  actions["board-block-none"] = () => {if (!blocking() || sending) return; picked = []; blockResult = null; checkBlocks(); draw();};
  actions["board-block-clear"] = () => {
    if (!blocking() || sending) return;
    picked = picked.filter(i => view.decision.options.find(o => o.index === i)?.cardId !== blockSelected);
    blockResult = null; checkBlocks(); draw();
  };
  actions["board-block-retry"] = () => {blockResult = null; checkBlocks(); draw();};
  document.addEventListener("toggle", event => {if (event.target.matches?.(".cm-block-list")) blockListOpen = event.target.open;}, true);
  actions["board-keep-order"] = el => {
    const d = view?.decision;
    if (!d || sending || d.mode !== "order" || el?.dataset?.choice !== d.id) return;
    picked = [...picked, ...d.options.map(o => o.index).filter(i => !picked.includes(i))];
    return actions["board-confirm"]();
  };
  actions["board-confirm"] = () => {
    const d = view.decision;
    if (!d || sending) return;
    if(choiceFlow || payNow(d))return actions["board-flow-confirm"]();
    if (String(d.id).startsWith("declare-attackers:") && attackProblem(d)) return;
    /* A single target goes Pick, Next, Review, Confirm. A counted target ("up to one", "any number", mode "many") has no Next
       and no Review: its Confirm is the commit, checked against its own min and max (ROB-204; the footer's count). */
    if(targetChoice(d) && d.mode!=="many" && d.kind!=="priority" && !targetReviewing && !d.options.find(o=>o.index===picked[0])?.decline)return;
    if (d.mode === "many" && targetChoice(d) && (picked.length < d.min || picked.length > d.max)) return;
    if (["one","boolean","index"].includes(d.mode)) {
      if (draftRevision !== view.revision || picked.length !== 1 || !d.options.some(o => o.index === picked[0])) return;
      /* Sent from its row: kept as a cast from the pop-up is, so the payment asked next knows what it is for (payCast). */
      if (d.kind === "priority") {const o = d.options.find(o => o.index === picked[0]); lastFlow = ["cast", "activate"].includes(o.act) ? {cardId: o.cardId, act: o.act, selections: [], match: view.matchId, trail: o.decisionPath || null} : null;}
      return send({indices:[...picked]});
    }
    if (blocking()) {
      if (!canSendBlocks()) return;
      blockResult = null; // A receipt alone must not reopen this already submitted draft.
      return send({indices: [...picked]});
    }
    if (d.mode === "ack") return send({indices: []});
    if (d.mode === "damage" || d.mode === "amount") return send({amounts: d.options.map((_, i) => Number(amounts[i]) || 0)});
    send({indices: picked});
  };
  actions["board-target-next"] = () => {
    const d=view?.decision;
    if(!d || sending || draftRevision!==view.revision || picked.length!==1 || !d.options.some(o=>o.index===picked[0]) || !targetChoice(d))return;
    targetReviewing=true;draw();
  };
  actions["board-direct"] = el => {
    const d=view?.decision,index=Number(el.dataset.index);
    if(!d || sending || Number(el.dataset.revision)!==view.revision || draftRevision!==view.revision || !d.options.some(o=>o.index===index))return;
    picked=[index];return actions["board-confirm"]();
  };
  actions["board-decline"] = el => {
    const d=view?.decision,o=d?.options.find(o=>o.index===Number(el.dataset.index));
    if(sending || !o?.decline || !(d.optional || o.optional))return;
    picked=[o.index];draftRevision=view.revision;return actions["board-confirm"]();
  };
  actions["board-draft-cancel"] = () => {if(sending || !picked.length)return;targetReviewing=false;picked=[];draftRevision=null;if(view?.decision?.kind==="priority")actionCard=null;draw();};
  actions["board-target-cycle"] = el => {const key=el.dataset.cycle;targetCycles.set(key,((targetCycles.get(key)||0)+1)%Number(el.dataset.count));draw();document.querySelector(`[data-cycle="${CSS.escape(key)}"]`)?.focus({preventScroll:true});};
  actions["board-target-page"] = el => {targetPage=Math.max(0,targetPage+Number(el.dataset.by));draw();};
  actions["board-reset"] = () => {targetReviewing=false;picked = []; draftRevision = null; draw();};
  actions["board-action-all"] = () => {actionCard = null; picked = []; draftRevision = null; draw();};
  actions["board-max"] = () => {setMatMax(!matMax); tableMenuOpen = false; draw(); document.querySelector("#cm-board [data-action=board-table-menu]")?.focus({preventScroll: true});};
  /* The full screen left by the browser's own way (Escape, its menu) ends Max with it. */
  document.addEventListener("fullscreenchange", () => {if (!document.fullscreenElement && matMax) {setMatMax(false); if (view && document.getElementById("cm-board")) draw();}});
  actions["board-hand-toggle"] = () => {handHidden = !handHidden; draw();};
  actions["board-focus"] = (el) => {
    const seat = Number(el.dataset.seat);
    /* A board in the Boards module focuses it; pressed again it gives the focus back (Rob, 2026-10-28), to your own board, in Focus as in 3D. The view stays
       the view it was (ROB-673: there is no Table view to return to). */
    if (el.closest(".cm-board-tile") && focus === seat && !phone() && seat !== view.seat) {focus = view.seat; return draw();}
    focus = seat; draw();
  };
  actions["board-rotate"] = (el) => {
    const n = players().length;
    if (!n) return;
    focus = ((focus ?? view.seat) + Number(el.dataset.by) + n) % n;
    draw();
  };

  function selectStack(id, fromPile=false) {
    const entries=view ? stackEntries() : [], section=document.querySelector('.cm-module-stack');
    if(!section || !entries.some(x=>x.key===id)) return;
    const old=section.querySelector('[data-stack-depth="0"]')?.cloneNode(true);
    const currentId=section.querySelector('[aria-pressed="true"]')?.dataset.stackId;
    if(id===currentId) return;
    const keyboard=section.contains(document.activeElement), scroll=section.querySelector('.cm-stack-list').scrollTop;
    stackSelected=id;section.outerHTML=stack({module:true});
    const next=document.querySelector('.cm-module-stack'), pile=next.querySelector('.cm-stack-pile'), front=pile.querySelector('[data-stack-depth="0"]');
    next.querySelector('.cm-stack-list').scrollTop=scroll;
    if(!reduced()) {
      if(old){old.classList.add('cm-stack-ghost');old.style.zIndex='9';pile.append(old);old.animate([{transform:'translate(0,0)'},{transform:'translate(30%,12px) rotate(7deg)',offset:.5},{transform:'translate(12px,18px) scale(.95)',opacity:0}],{duration:360,easing:'ease-in-out'}).finished.catch(()=>{}).finally(()=>old.remove());}
      front.animate([{transform:'translate(12px,18px) scale(.95)'},{transform:'translate(-15%,4px) rotate(-4deg)',offset:.5},{transform:'translate(0,0)'}],{duration:360,easing:'ease-in-out'});
    }
    if(keyboard) (fromPile ? pile : [...next.querySelectorAll('[data-stack-id]')].find(el=>el.dataset.stackId===id))?.focus({preventScroll:true});
  }
  actions['board-stack-select']=el=>selectStack(el.dataset.stackId);
  actions['board-stack-cycle']=()=>{
    const entries=view ? stackEntries() : [];if(entries.length<2)return;
    const index=Math.max(0,entries.findIndex(x=>x.key===stackSelected));
    selectStack(entries[(index+1)%entries.length].key,true);
  };
  actions["board-hand-cycle"] = (el) => cycleHand(Number(el.dataset.seat), Number(el.dataset.by));
  function cycleHand(seat, direction) {
    const p=players().find(x=>x.playerId===seat), n=p?.zones.Hand.count || 0;
    if(n>7) {
      handStarts.set(seat,((handStarts.get(seat)||0)+direction+n)%n);draw();
      if(!globalThis.CrankMotion?.reduced()) document.querySelector(".cm-stage-fan-cards")?.animate([{transform:`translateX(${direction*28}px)`,opacity:.75},{transform:"translateX(0)",opacity:1}],{duration:180,easing:"ease-out"});
    }
  }
  actions["board-stage-side"] = () => {stageSide = chatOpen || !stageSide; chatOpen = false; if (stageSide) chatUnread = 0; if (phone() && stageSide) stageRail = false; draw();};
  actions["board-chat"] = () => {chatOpen = !chatOpen; stageSide = chatOpen; if (popupDrawers) popupDrawers.right = false; if (chatOpen) {chatUnread = 0; if (phone()) stageRail = false;} draw(); if (chatOpen) C.chat.show(true, {focus: true});};
  let modulePress = null;
  document.addEventListener('pointerdown', event => {
    const header = event.target.closest?.('.cm-stage-module>header');
    modulePress = header ? {header,x:event.clientX,y:event.clientY,moved:false} : null;
    if(tableMenuOpen && !event.target.closest?.('.cm-table-menu,#cm-dialog')) {
      tableMenuOpen=false;document.getElementById('cm-table-menu')?.remove();
      document.querySelector('[data-action=board-table-menu]')?.setAttribute('aria-expanded','false');
    }
  }, true);
  document.addEventListener('pointermove', event => {if(modulePress && Math.hypot(event.clientX-modulePress.x,event.clientY-modulePress.y)>4)modulePress.moved=true;},true);
  document.addEventListener('click', event => {
    if(modulePress?.moved && event.target.closest?.('.cm-stage-module>header')===modulePress.header) {event.preventDefault();event.stopImmediatePropagation();}
    modulePress=null;
  },true);
  actions['board-module-toggle'] = el => {
    const id = el.dataset.module; if (id === 'actions') actionsShut = !actionsShut;
    else if (foldedModules.has(id)) foldedModules.delete(id); else foldedModules.add(id);
    draw();
  };
  document.addEventListener('keydown', event => {
    if (!event.target.matches?.('.cm-stage-module>header[data-action=board-module-toggle]') || !['Enter',' '].includes(event.key)) return;
    event.preventDefault(); actions['board-module-toggle'](event.target);
  });
  actions['board-table-menu'] = el => {tableMenuOpen = !tableMenuOpen; cameraOpen = false; confirmEnd = false; opened(el,tableMenuOpen); draw();};
  actions['board-table-rules'] = () => {tableMenuOpen = false; C.modal('Game rules', `<p>${e(table?.rules?.name || 'Commander')}</p>${b('Close','close')}`); draw();};
  actions['board-leave-page'] = () => {C.board.close(); C.go('game');};
  actions["board-profile"] = el => {if(C.accountMenuOpen?.())C.closeAccountMenu?.();else C.openAccountMenu?.(el);};
  /* The drawer's own way to its settings: which modules sit where, in Settings › Gameplay. */
  actions["board-modules-choose"] = () => {C.openSettings({tab: "gameplay", pane: "modules"});};
  actions["board-modules-edit"] = () => {paneEditing = !paneEditing; draw();};
  actions["board-module-move"] = el => {
    const side=el.dataset.side || "right", ids = paneModules(side), from = ids.indexOf(el.dataset.module), to = from + Number(el.dataset.by);
    if (from < 0 || to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to], ids[from]];
    return savePaneModules(ids,side);
  };
  actions["board-module-remove"] = el => savePaneModules(paneModules(el.dataset.side).filter(id => id !== el.dataset.module),el.dataset.side);
  /* Whole battlefield cards form rows instead of disappearing under their neighbors. A partial next
     row is a quiet cue to scroll; it is only reserved when a whole row fits above it. */
  function fitCardRows(host) {
    fitCardMarks(host);
    const free=el=>{for(const k of ['height','max-height','padding-top','box-sizing'])el.style.removeProperty(k);};
    for(const field of host.querySelectorAll('.cm-board-field'))free(field);
    for(const section of host.querySelectorAll('[data-card-section]:not(.cm-board-placed)')) {
      free(section);
      const cards=[...section.children];if(!cards.length)continue;
      const width=Math.max(...cards.map(c=>c.offsetWidth)), height=Math.max(...cards.map(c=>c.offsetHeight));
      // Tapping rotates within the same slot; corners may tuck under adjacent cards.
      const cellWidth=Math.ceil(width),cellHeight=Math.ceil(height);
      section.style.setProperty('--zone-cell-width',`${cellWidth}px`);
      section.style.setProperty('--zone-pitch',`${Math.max(cellWidth*.3,cellWidth+width*Math.min(0,spacing())/100)}px`);
      section.style.setProperty('--zone-cell-height',`${cellHeight}px`);
      const viewport=section.closest('.cm-board-field') || section;
      const inset=viewport===section ? 4 : section.offsetTop+4;
      /* A ROW THAT SCROLLS KEEPS A TURNED CARD WHOLE (ROB-674). A row clips only while it scrolls (the layers,
         crankmagic-stage.css). A card turned 30 degrees stands `air` above its cell and as much below it, and a card cut
         short stands further past than a whole one did. So a row
         sized here to scroll (the lands) keeps that air above its first row, and shows at least that much of the next
         row under the last one in sight, whether or not a card is turned now: tapping turns a card in its slot and
         moves none. The battlefield is as tall as the divider leaves it (its height is not set here), as before. */
      const air=viewport===section ? Math.max(0,(width*cardRow(section)-cellHeight)/2) : 0;
      const available=viewport.clientHeight, gap=Math.max(0,width*spacing()/100), peek=Math.max(10,Math.round(cellHeight*.16),Math.ceil(air));
      const rows=Math.floor((available-inset-air-peek)/(cellHeight+gap));
      const columns=Math.max(1,Math.floor((section.clientWidth-8+gap)/(cellWidth+gap)));
      if(rows>=1 && cards.length>rows*columns && (!section.closest('.cm-board-field') || section.parentElement===viewport.firstElementChild)) {
        if(viewport===section){viewport.style.boxSizing='border-box';viewport.style.paddingTop=`${4+air}px`;}   /* the whole box: the air, the rows, and the peek under them */
        viewport.style.height=`${inset+air+rows*(cellHeight+gap)+peek}px`;
      }
    }
    /* A BATTLEFIELD THAT SCROLLS SHOWS IT (ROB-700). Its height is what the divider leaves it, so whether a row was cut at its foot -- the only sign
       that there are rows below -- was chance: three rows could fit to the pixel, or the foot fall in the gap between two groups, and nothing said
       the fourth was there (a board 33px taller did exactly that at 1440x900). Where a battlefield has more than it shows and no card is cut at its
       foot, it ends a little short of the last whole row's foot, by the peek a row of lands shows of the next: that row is the cue. Measured as the
       battlefield rests, whatever it is scrolled to, so scrolling it changes nothing. */
    for(const field of host.querySelectorAll('.cm-board-field')){
      const room=field.clientHeight;if(!room || field.scrollHeight<=room+1)continue;
      const rows=[];
      for(const card of field.querySelectorAll('[data-card-section]:not(.cm-board-placed)>[data-card]')){
        let y=0,el=card;while(el && el!==field){y+=el.offsetTop;el=el.offsetParent;}
        if(el===field && card.offsetHeight)rows.push([y,y+card.offsetHeight]);
      }
      if(!rows.length || rows.some(([top,foot])=>top<room-6 && foot>room))continue;
      const whole=rows.filter(([,foot])=>foot<=room);if(!whole.length)continue;
      const [top,foot]=whole.reduce((a,b)=>b[1]>a[1]?b:a),peek=Math.max(10,Math.round((foot-top)*.16));
      if(foot-peek-top<12)continue;
      field.style.boxSizing='border-box';field.style.maxHeight=`${field.offsetHeight-(room-(foot-peek))}px`;   /* its height is the stylesheet's (auto, the divider's share): this is the most of it */
    }
    clearOfPlaced(host);
  }
  /* A CARD'S MARKS NEVER SIT ON ITS POWER AND TOUGHNESS (ROB-674). A counter's mark at the bottom left ran under the badge at
     the bottom right on a small card ("0 stun" over "2/2" on a 73px card), and a card cut short shows more of it. Where the
     two do not fit side by side the marks stand on the badge's top edge, measured, and stack upward from there as they
     always did; where a card is too short even for that, the badge is the one drawn on top (crankmagic-stage.css). */
  /* ...and a mark never leaves its card (ROB-697). A mark lifted over the badge of a short card rose past the card's top: 3px
     over it on Focus's board at 1280x720, whose cards are 38px tall whenever the top is where the action pop-up's line of words
     puts it (while another player had the turn before; always, now that the top holds). Where the lift would pass the top the
     card is snug: its badge loses the padding over and under its figures (data-snug, crankmagic-stage.css), which is the room a
     15px mark needs on a card that short; and on a card shorter still the mark stops at the top, under the badge. */
  function fitCardMarks(host) {
    for(const marks of host.querySelectorAll('.cm-mat [data-card-section] .cm-bcard>.cm-bcard-marks')){
      const card=marks.parentElement,pt=card.querySelector(':scope>.cm-bcard-pt');
      marks.style.removeProperty('bottom');card.removeAttribute('data-snug');
      if(!pt || !pt.offsetWidth || !marks.offsetWidth)continue;
      if(marks.offsetLeft+marks.offsetWidth+2<=pt.offsetLeft)continue;
      const lift=()=>card.clientHeight-pt.offsetTop+2,most=Math.max(0,card.clientHeight-marks.offsetHeight);
      if(lift()>most)card.setAttribute('data-snug','');
      marks.style.bottom=`${Math.min(lift(),most)}px`;
    }
  }
  /* A phone's swap bar is as tall as its spell's name needs, and this is the room from its top to the board's foot: an open drawer ends above it (crankmagic-stage.css). */
  function fitSwapBar(host) {
    const bar=host.querySelector('.cm-mana-swap.is-phone');
    if(bar)host.style.setProperty('--swap-h',`${Math.ceil(host.getBoundingClientRect().bottom-bar.getBoundingClientRect().top)}px`);else host.style.removeProperty('--swap-h');
  }
  function fitCombatStrip(host=document) {
    const strip=host.querySelector('.cm-r4-combat:not(.is-draft)'),row=strip?.querySelector('.cm-combat-groups');if(!row)return;
    const left=row.scrollLeft>1,right=row.scrollLeft+row.clientWidth<row.scrollWidth-2;
    strip.querySelector('[data-by="-1"]').hidden=!left;strip.querySelector('[data-by="1"]').hidden=!right;
    const r=row.getBoundingClientRect(),hidden=[...row.children].filter(el=>el.getBoundingClientRect().right>r.right+1).length,more=strip.querySelector('[data-combat-more]');
    if(more){more.hidden=!hidden;more.textContent=`+${hidden} more`;}
  }
  document.addEventListener('scroll',event=>{if(event.target.matches?.('.cm-r4-combat:not(.is-draft) .cm-combat-groups'))fitCombatStrip(document);},true);
  document.addEventListener('keydown',event=>{
    if(!event.target.matches?.('.cm-r4-combat:not(.is-draft) .cm-combat-groups') || !['ArrowLeft','ArrowRight'].includes(event.key))return;
    event.preventDefault();actions['board-combat-scroll']({dataset:{by:event.key==='ArrowRight'?'1':'-1'}});
  });
  function lightCombat(id,on) {for(const el of document.querySelectorAll(`#cm-board .cm-mat .cm-bcard[data-card="${id}"]`))el.classList.toggle('is-lit',on);}
  for(const [kind,on] of [['pointerover',true],['pointerout',false],['focusin',true],['focusout',false]])document.addEventListener(kind,event=>{
    const el=event.target.closest?.('[data-combat-light]');if(!el || el.contains(event.relatedTarget))return;lightCombat(el.dataset.combatLight,on);
  });
  function fitZoneNavigation(host) {
    for(const el of host.querySelectorAll('[data-zone-scroll]')) {
      delete el.dataset.zoneScroll;el.removeAttribute('tabindex');
      /* A zone that has a name of its own (ROB-674) gets it back when it stops scrolling. */
      if(el.dataset.zoneName){el.setAttribute('role','group');el.setAttribute('aria-label',el.dataset.zoneName);}else{el.removeAttribute('role');el.removeAttribute('aria-label');}
    }
    for(const section of host.querySelectorAll('[data-card-section]:not(.cm-board-placed)')) {
      const parent=section.parentElement;
      const field=section.closest('.cm-board-field');
      const candidates=field?[field]:[section,parent];
      const el=candidates.find(e=>e.scrollWidth>e.clientWidth+1&&/auto|scroll/.test(getComputedStyle(e).overflowX)) || candidates.find(e=>e.scrollHeight>e.clientHeight+1&&/auto|scroll/.test(getComputedStyle(e).overflowY));
      if(!el)continue;
      el.dataset.zoneScroll=field?`${section.dataset.cardSection.split(':')[0]}:battlefield`:section.dataset.cardSection;el.tabIndex=0;el.setAttribute('role','region');
      const [seat,area]=el.dataset.zoneScroll.split(':');
      el.setAttribute('aria-label',`${nameOf(Number(seat))}: ${area==='others'?'other permanents':area}; scroll to explore`);
    }
  }
  document.addEventListener('wheel', event => {
    const row=event.target.closest?.('[data-zone-scroll]');
    if(event.defaultPrevented||!row||event.ctrlKey||event.metaKey)return;
    const horizontal=row.scrollWidth>row.clientWidth+1 && (event.shiftKey || Math.abs(event.deltaX)>Math.abs(event.deltaY) || row.scrollHeight<=row.clientHeight+1);
    const unit=event.deltaMode===1?16:event.deltaMode===2?(horizontal?row.clientWidth:row.clientHeight):1;
    // Chain vertical wheel input to the phone frame when this zone cannot move farther.
    const phone=row.closest('.cm-phone-battlefield');
    if(phone && !horizontal && ((event.deltaY>0 && row.scrollTop>=row.scrollHeight-row.clientHeight-1) || (event.deltaY<0 && row.scrollTop<=0))){event.preventDefault();phone.scrollTop+=event.deltaY*unit;peek(null);return;}
    if(row.scrollWidth<=row.clientWidth+1 && row.scrollHeight<=row.clientHeight+1)return;
    event.preventDefault();
    if(horizontal) {
      row.scrollLeft += (event.deltaX || event.deltaY) * unit;
    }
    else row.scrollTop+=event.deltaY*unit;
    peek(null);
  }, {passive:false});
  document.addEventListener('keydown',event=>{
    const row=event.target.matches?.('[data-zone-scroll]')?event.target:null;
    if(!row||event.altKey||event.ctrlKey||event.metaKey||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','PageUp','PageDown','Home','End'].includes(event.key))return;
    event.preventDefault();const horizontal=row.scrollWidth>row.clientWidth+1 && (['ArrowLeft','ArrowRight'].includes(event.key) || row.scrollHeight<=row.clientHeight+1),prop=horizontal?'scrollLeft':'scrollTop',page=horizontal?row.clientWidth:row.clientHeight;
    if(event.key==='Home')row[prop]=0;
    else if(event.key==='End')row[prop]=horizontal?row.scrollWidth:row.scrollHeight;
    else row[prop]+=(['ArrowLeft','ArrowUp','PageUp'].includes(event.key)?-1:1)*(event.key.startsWith('Page')?page*.85:48);
    peek(null);
  });
  document.addEventListener('pointerdown',event=>{
    const row=event.target.closest?.('[data-zone-scroll]');
    // Touch keeps native scrolling; card drags keep their separate arrange/action behavior.
    if(!row||event.button!==0||event.pointerType==='touch'||event.target.closest('button,a,input,select,textarea,[role=button]'))return;
    event.preventDefault();peek(null);row.focus({preventScroll:true});row.setPointerCapture(event.pointerId);
    const box=row.getBoundingClientRect(),start={x:event.clientX,y:event.clientY,left:row.scrollLeft,top:row.scrollTop};
    row.classList.add('is-zone-dragging');
    const move=next=>{if(next.pointerId!==event.pointerId)return;row.scrollLeft=start.left-(next.clientX-start.x)*row.offsetWidth/box.width;row.scrollTop=start.top-(next.clientY-start.y)*row.offsetHeight/box.height;};
    const end=next=>{if(next.pointerId!==event.pointerId)return;row.classList.remove('is-zone-dragging');row.removeEventListener('pointermove',move);row.removeEventListener('pointerup',end);row.removeEventListener('pointercancel',end);row.removeEventListener('lostpointercapture',end);if(row.hasPointerCapture(next.pointerId))row.releasePointerCapture(next.pointerId);};
    row.addEventListener('pointermove',move);row.addEventListener('pointerup',end);row.addEventListener('pointercancel',end);row.addEventListener('lostpointercapture',end);
  });
  /* DRAG A CARD (ROB-328, a hand card over the mat; ROB-689, every card: Rob, 2026-12-24: "I should be able to drag and drop cards
     to cause actions"). One drag for a mouse, a pen and a finger (held a moment first, so a swipe still scrolls), from the hand,
     the battlefield and your own command zone, graveyard and exile. What letting go does is decided in one place, dropAt, which
     paints it while the card is held and is asked again on release:
       - over something the card can target (an Equipment over a creature, a spell or an ability over its target): its pop-up
         opens with that target picked;
       - a hand card over the rest of your mat: exactly what pressing it opens (every way to cast, mode and payment still asked);
       - over the hand: its place in the hand;
       - while you declare attackers, over a player, planeswalker or battle: it attacks there; over your own mat: it stays home.
         While you declare blockers, over an attacker: it blocks it;
       - a card of the battlefield over bare battlefield: it stands there; beside a card of a row: it joins that row there.
     A drop never sends a play, a cast or an activation: the player still confirms it. Escape, a lost pointer or a table that moved
     on puts the card back. A card that cannot go where it is held says why, in the room's own words where it gives them. */
  const HAND_CARD = "#cm-board .cm-stage-fan:not(.is-backs) .cm-bcard[data-card], #cm-board .cm-board-hand:not(.is-backs) .cm-board-hand-cards .cm-bcard[data-card], #cm-board .cm-hand-fan .cm-bcard[data-card]";
  const FIELD_CARD = "#cm-board .cm-mat .cm-bcard[data-arrange-card], #cm-board .cm-mat .cm-attached>.cm-bcard[data-card], #cm-board .cm-mat .cm-attached .cm-card-slot>.cm-bcard[data-card]";
  const PILE_CARD = "#cm-board .cm-mat.is-you .cm-board-pile .cm-bcard[data-card]";
  const HAND_SLOT = ".cm-stage-fan-slot, .cm-hand-slot";
  const HAND_LIFT = 6, HAND_HOLD = 320;
  let handDrag = null, handClickGuard = false;
  const handCardEl = id => [...document.querySelectorAll(HAND_CARD)].find(el => el.dataset.card === String(id));
  const draggedEl = d => d.from === "hand" ? handCardEl(d.id) : [...document.querySelectorAll(d.from === "pile" ? PILE_CARD : FIELD_CARD)].find(el => el.dataset.card === String(d.id));
  const cardPlace = c => (c.types || []).includes("Land") ? "lands" : (c.types || []).some(t => t === "Instant" || t === "Sorcery") ? "table" : "battlefield";
  const PLACE_WORDS = {lands: "⤓ Lands", battlefield: "⤓ Battlefield", table: "✦ Cast"};
  /* Why nothing can be done with a card at this moment, whichever card it is; null when it is the player's to act. */
  function dropWait(c) {
    if (view.spectator || view.status === "finished") return "You are not playing this game.";
    if (sending) return "The game is still taking your last move.";
    if (!view.decision) return c.why || "It is not your turn to act.";
    if (view.decision.kind !== "priority") return "Answer the question first.";
    if (decisionPopup()) return "Finish or cancel the choice in front of you first.";
    return null;
  }
  /* Whether this card can land now, and if not the reason in words. Only what the room offers counts: a play or a cast. */
  function handLanding(id) {
    const c = findCard(id);
    if (!view || !c) return {ok: false, why: "That card is not in your hand now."};
    const wait = dropWait(c); if (wait) return {ok: false, why: wait};
    if (optionsFor(id).some(o => ["play-land", "cast"].includes(o.act))) return {ok: true, place: cardPlace(c)};
    return {ok: false, why: c.why || "Nothing to do with it now."};
  }
  const handMatUnder = (x, y, hit = document.elementFromPoint(x, y)) => {
    const mat = hit?.closest?.("#cm-board .cm-mat[data-seat]");
    return mat ? {mat, own: Number(mat.dataset.seat) === view?.seat} : null;
  };
  /* What the card can target now: "object:12" or "player:1" -> the offers that name it. */
  function dropAims(id) {
    const aims = new Map(), c = findCard(id);
    if (!c || dropWait(c)) return aims;
    for (const o of pathOptions(optionsFor(id).filter(o => !["undo-land", "undo-mana", "undo-play"].includes(o.act)))) for (const n of o.path) {
      if (n.kind !== "target" || !Array.isArray(n.value)) continue;
      const key = `${n.value[0]}:${n.value[1]}`;
      if (!aims.has(key)) aims.set(key, {to: n.value, indices: new Set()});
      aims.get(key).indices.add(o.index);
    }
    return aims;
  }
  const isEquipment = c => /\bEquipment\b/.test(typeLineOf(c));
  /* An Equipment held over a card nothing offers to attach it to says why: the rule it runs into, or that equipping is not open now. */
  function equipWhy(c, over) {
    const wait = dropWait(c); if (wait) return wait;
    const name = over.name || "That card", s = view.state;
    if (over.controller !== view.seat) return "Equip a creature you control.";
    if (!(over.types || []).includes("Creature")) {const g = gauges(over).find((x) => x.count < x.needs); return `${name} is not a creature now${g && over.sometimesCreature ? `: ${gaugeWords(g)}` : ""}.`;}
    if (dropAims(c.cardId).size) return `${name} can't be equipped with it.`;
    if (s.turnPlayerId !== view.seat || !["MAIN1", "MAIN2"].includes(s.phase) || s.stack.length) return "Equip in your main phase, with the stack empty.";
    return "Equip is not offered now: check your untapped mana.";
  }
  const cardUnder = hit => {
    const el = hit?.closest?.(".cm-bcard[data-card]") || hit?.closest?.(".cm-land-stack, .cm-card-slot")?.querySelector(".cm-bcard[data-card]");
    return el && el.closest("#cm-board") ? el : null;
  };
  const membersOf = el => el.dataset.landMembers ? el.dataset.landMembers.split(",").map(Number) : [Number(el.dataset.card)];
  /* Where a card of yours held at (x, y) would stand: the middle as shares of its zone, and the box to draw. Null outside its zone (a land's is the lands', any
     other card's the battlefield: the divider between them holds). Snapped, the nearest cell with no card in it, else the nearest with none placed in it. */
  function spotAt(d, grid, x, y) {
    const lands = /:(placed-)?lands$/.test(d.section), el = draggedEl(d), p = matPoint(grid, x, y), zone = el && placeZone(grid, lands, el.offsetWidth, el.offsetHeight);
    if (!p || !zone || p.x < zone.l || p.y < zone.t || p.x > zone.l + zone.W || p.y > zone.t + zone.H) return null;
    return {lands, ids: membersOf(el), ...spotIn(zone, el, grid, lands, p.x - zone.l, p.y - zone.t, d)};
  }
  /* Whether a cell's middle is where a pointer reaches the mat: a mark is laid at each middle and read back, whatever the table's tilt. */
  function inSight(grid, zone) {
    const marks = document.createElement("div"); marks.className = "cm-spot-marks"; marks.setAttribute("aria-hidden", "true");
    marks.innerHTML = zone.cells.map((c) => `<i style="left:${zone.l + c.l + c.w / 2}px;top:${zone.t + c.t + c.h / 2}px"></i>`).join(""); grid.append(marks);
    const at = [...marks.children].map((i) => i.getBoundingClientRect()); marks.remove();
    const seen = new Set(zone.cells.filter((c, i) => grid.contains(document.elementFromPoint(at[i].x, at[i].y))));
    return (c) => seen.has(c);
  }
  function spotIn(zone, el, grid, lands, x, y, memo = {}) {
    const w = el.offsetWidth, h = el.offsetHeight, box = {l: Math.max(0, Math.min(zone.W - w, x - w / 2)), t: Math.max(0, Math.min(zone.H - h, y - h / 2)), w, h};
    if (!snapping()) return {x: x / zone.W, y: y / zone.H, box, snap: false};
    /* Measured once, and again when the board was drawn anew, or its size or the camera changed under the card: a fight that begins while it is held does both. */
    const g = mode === "full" ? globalThis.CrankStage?.geometryNow?.() : null, laid = JSON.stringify([zone.W, zone.H, w, h, innerWidth, innerHeight, g && [g.angle, g.sx, g.pan, g.height]]);
    if (memo.near?.el !== el || memo.near.laid !== laid) {
      const own = el.closest(".cm-placed") || el, others = (part) => [...grid.querySelectorAll(`:scope>${part}`)].filter((o) => !o.contains(own) && !own.contains(o)).map((o) => {const b = boxIn(grid, o); return {...b, l: b.l - zone.l, t: b.t - zone.t};});
      const placed = others(`.cm-board-placed${lands ? ".is-lands" : ":not(.is-lands)"}>.cm-placed`), rows = others(`${lands ? ".cm-board-lands" : ".cm-board-field"} [data-card-section]>*`);
      const open = zone.cells.filter(freeOf(placed));
      /* A place whose middle is under the hand, or off the window, is taken only where there is no other. */
      const seen = inSight(grid, zone), clear = open.filter(freeOf(rows)), some = (...lists) => lists.find((list) => list.length) || zone.cells;
      memo.near = {el, laid, open: some(clear.filter(seen), open.filter(seen), clear, open)};
    }
    const cell = nearest(memo.near.open, x, y);
    return {x: (cell.l + w / 2) / zone.W, y: (cell.t + h / 2) / zone.H, box: cell, snap: true};
  }
  /* WHAT LETTING GO HERE DOES. `kind` says it; `tag` is what the held card wears; `say` is a refusal worth a notice on release. */
  function dropAt(x, y) {
    const d = handDrag, id = d.id, c = findCard(id), hit = document.elementFromPoint(x, y), over = handMatUnder(x, y, hit);
    const off = (tag = "✗") => ({kind: "off", landing: "off", tag}), refused = why => ({kind: "refused", landing: "refused", tag: `✗ ${why}`, say: why});
    const stay = {kind: "stay", landing: "stay", tag: ""};
    if (!c || !view) return off();
    const el = cardUnder(hit), target = el && !el.closest(HAND_SLOT) ? el : null, ids = target ? membersOf(target) : [], onSelf = ids.includes(id);
    const seatEl = hit?.closest?.("#cm-board :is(.cm-mat,.cm-stage-slot,.cm-flat-rear)[data-seat]"), seat = seatEl ? Number(seatEl.dataset.seat) : null;
    const box = target?.getBoundingClientRect(), side = box ? (x - box.left) / box.width : 0;
    const aimed = () => {
      const aims = heldAims(d), key = target && !onSelf ? ids.map(i => `object:${i}`).find(k => aims.has(k)) : null;
      const at = key ? aims.get(key) : !target && seat !== null && seat !== view.seat ? aims.get(`player:${seat}`) : null;
      if (!at) return null;
      const name = key ? findCard(at.to[1])?.name || "that card" : nameOf(seat), verb = d.from !== "field" ? "Cast" : isEquipment(c) ? "Equip" : "Use";
      return {kind: "aim", landing: "target", tag: `${verb} → ${name}`, aim: at, el: key ? target : seatEl};
    };
    /* ---- from the hand, or the top of a pile of yours ---- */
    if (d.from !== "field") {
      if (d.from === "hand") {
        const slot = hit?.closest?.(HAND_SLOT), slots = [...document.querySelectorAll("#cm-board .cm-stage-fan:not(.is-backs) .cm-stage-fan-slot, #cm-board .cm-hand-fan .cm-hand-slot")].filter(s => s.getClientRects().length);
        const boxes = slots.map(s => ({s, r: s.querySelector(".cm-bcard")?.getBoundingClientRect() || s.getBoundingClientRect()}));
        const inTray = slot || (boxes.length && !target && !handBare(hit) && y >= Math.min(...boxes.map(b => b.r.top)) && x >= Math.min(...boxes.map(b => b.r.left)) - 24 && x <= Math.max(...boxes.map(b => b.r.right)) + 24);
        if (inTray && boxes.length) {
          const near = boxes.sort((a, b) => Math.abs(x - (a.r.left + a.r.right) / 2) - Math.abs(x - (b.r.left + b.r.right) / 2))[0], to = near.s.querySelector(".cm-bcard[data-card]")?.dataset.card;
          if (!to || to === String(id)) return {...stay, landing: "hand"};
          return {kind: "hand", landing: "hand", tag: "⇆ Your hand", target: to, after: x > (near.r.left + near.r.right) / 2, el: near.s};
        }
      } else if (hit?.closest?.(".cm-board-pile")?.contains(draggedEl(d) || null)) return stay;
      const land = handLanding(id);
      if (!land.ok) return refused(land.why);
      const aim = aimed(); if (aim) return aim;
      if (over?.own) return {kind: "play", landing: land.place, tag: PLACE_WORDS[land.place], mat: over.mat};
      return off(over ? "✗ Not your mat" : "→ Your mat");
    }
    /* ---- from the battlefield ---- */
    const mine = !view.spectator && c.controller === view.seat, attack = mine ? attacking() : null;
    if (attack && attack.options.some(o => o.cardId === id)) {
      const button = hit?.closest?.("[data-action=board-attack-target]"), seen = target && !onSelf ? attack.options.find(o => ids.includes(o.planeswalkerId ?? o.battleId)) : null;
      const key = button ? button.dataset.target : seen ? attackKey(seen) : seat !== null && seat !== view.seat ? `${seat}:` : null;
      if (key) return attackOptionFor(attack, id, key) ? {kind: "attack", landing: "attack", tag: `⚔ ${attackTargetName(key)}`, key, el: seen ? target : button || seatEl} : refused(`${attackName(id)} can't attack ${attackTargetName(key)}.`);
      if (over?.own && !target && attackChosen(attack).some(o => o.cardId === id)) return {kind: "home", landing: "home", tag: "✗ Not attacking", mat: over.mat};
    }
    if (mine && blocking() && !sending) {
      const pairs = view.decision.options.filter(o => o.cardId === id && o.attackerId !== undefined);
      const o = target && !onSelf ? pairs.find(o => ids.includes(o.attackerId)) : null;
      if (o) return picked.includes(o.index) ? {...stay, tag: "✓"} : {kind: "block", landing: "block", tag: `⛨ ${findCard(o.attackerId)?.name || "attacker"}`, index: o.index, el: target};
      if (over?.own && !target && pairs.some(o => picked.includes(o.index))) return {kind: "unblock", landing: "home", tag: "✗ Not blocking", mat: over.mat, indices: pairs.map(o => o.index).filter(i => picked.includes(i))};
    }
    /* Let go over its own place: a card of a row has not moved, snapped; a placed one, or a free one, moves by as little as it was taken. */
    if (onSelf && !(mine && d.section && canPlace() && (!snapping() || d.section.includes(":placed")))) return stay;
    /* The middle of a card is what the drop is for; its sides are a place beside it. */
    const middle = target && !onSelf && side > .2 && side < .8;
    if (mine && (middle || !target || onSelf)) {
      const aim = aimed(); if (aim) return aim;
      const under = middle ? findCard(ids[0]) : null;
      if (under && isEquipment(c) && !(under.attachments || []).includes(id) && !under.types.includes("Land") && target.closest(".cm-mat")) return refused(equipWhy(c, under));
    }
    if (!d.section) return off(mine && isEquipment(c) ? "→ A creature" : "✗");
    const place = (row, to, after) => ({kind: "row", landing: "row", tag: "⇆", row, target: to?.dataset.card, after, el: to});
    const section = hit?.closest?.("[data-card-section]");
    const rowName = section?.dataset.cardSection || "", land = /:(placed-)?lands$/.test(d.section), ownRow = land ? rowName.endsWith(":lands") : BATTLE_ROW.test(rowName);
    /* A card on another player's mat keeps to its own row. */
    if (!mine) return rowName === d.section ? place({name: d.section, el: section}, target, side > .5) : off();
    if (!canPlace()) {
      if (land) return rowName === d.section ? place({name: d.section, el: section}, target, side > .5) : off();
      if (!over?.own || !(section && !rowName.endsWith(":lands") || hit.closest(".cm-board-field"))) return off("→ Battlefield");
      const row = rowUnder(hit, y, view.seat); return row ? place(row, target, side > .5) : off();
    }
    const grid = over?.own ? over.mat.querySelector(".cm-mat-grid") : null, spot = grid && spotAt(d, grid, x, y);
    if (!spot) return off(land ? "→ Lands" : "→ Battlefield");
    /* Snapped, over a card of a row it joins that row there. Free, it stands where it is, over that card. */
    if (target && ownRow && snapping()) return place({name: rowName, el: section}, target, side > .5);
    return {kind: "spot", landing: "spot", tag: spot.ids.length > 1 ? `⤓ ×${spot.ids.length}` : "⤓", grid, ...spot};
  }
  /* Bare table or mat under the pointer, not the hand's own tray. */
  const handBare = hit => !!hit?.closest?.(".cm-mat") && !hit.closest(".cm-stage-hand");
  const HAND_MARKS = ["is-hand-drop-ok", "is-hand-drop-no", "is-hand-drop-row", "is-hand-lifted", "is-drop-target", "is-drop-on", "is-drop-before", "is-drop-after"];
  const clearHandMarks = () => {document.querySelectorAll(HAND_MARKS.map(m => `.${m}`).join(",")).forEach(el => el.classList.remove(...HAND_MARKS)); document.querySelectorAll(".cm-spot-here").forEach(el => el.remove());};
  /* What the held card can target, read once for a view: a board of thirty cards is not searched again at every move of the pointer. */
  function heldAims(d) {
    if (d.aimed?.view !== view || d.aimed.sending !== sending || d.aimed.el !== d.el) d.aimed = {view, sending, el: d.el, aims: dropAims(d.id)};
    return d.aimed.aims;
  }
  function handDragPaint(x, y) {
    const d = handDrag; if (!d?.ghost) return;
    d.x = x; d.y = y;
    d.ghost.style.transform = `translate(${Math.round(x - d.w / 2)}px,${Math.round(y - d.h * .4)}px)`;
    /* The marks of a drag are set once, and again only when the board was drawn anew under it. */
    if (!d.marked || !d.el.isConnected) {
      d.el = draggedEl(d) || d.el; d.marked = []; d.near = null; clearHandMarks(); d.el.classList.add("is-hand-lifted");
      /* Everything it can target now, lit while it is held. */
      const aims = heldAims(d);
      if (aims.size) for (const el of document.querySelectorAll("#cm-board .cm-mat .cm-bcard[data-card]")) if (membersOf(el).some(i => i !== d.id && aims.has(`object:${i}`))) el.classList.add("is-drop-target");
    }
    const at = dropAt(x, y), tag = d.ghost.querySelector(".cm-hand-ghost-tag"), no = at.kind === "refused", marks = [], mark = (el, name) => {if (el) marks.push([el, name]);};
    d.ghost.classList.toggle("is-refused", no); d.ghost.dataset.landing = at.landing;
    if (tag.textContent !== at.tag) tag.textContent = at.tag;
    tag.hidden = !at.tag;
    if (no) {const mat = handMatUnder(x, y); if (mat?.own) mark(mat.mat, "is-hand-drop-no");}
    else if (at.kind === "play" || at.kind === "home" || at.kind === "unblock") mark(at.mat, "is-hand-drop-ok");
    if (at.kind === "play") {
      const own = at.mat.dataset.seat, row = at.landing === "lands" ? at.mat.querySelector(`[data-card-section="${own}:lands"]`) : at.landing === "battlefield" ? at.mat.querySelector(".cm-board-field") : null;
      mark(row, "is-hand-drop-row");
    } else if (at.kind === "hand" || at.kind === "row") mark(at.el, at.after ? "is-drop-after" : "is-drop-before");
    else if (["aim", "attack", "block"].includes(at.kind)) mark(at.el, "is-drop-on");
    if (marks.length !== d.marked.length || marks.some(([el, name], i) => d.marked[i][0] !== el || d.marked[i][1] !== name)) {
      for (const [el, name] of d.marked) el.classList.remove(name);
      for (const [el, name] of marks) el.classList.add(name);
      d.marked = marks;
    }
    paintSpot(at.kind === "spot" ? at : null);
  }
  /* The place a held card would take, drawn where it would stand. */
  function paintSpot(at) {
    let here = document.querySelector(".cm-spot-here");
    if (!at) {here?.remove(); return;}
    if (here?.parentElement !== at.grid) {here?.remove(); here = Object.assign(document.createElement("i"), {className: "cm-spot-here"}); here.setAttribute("aria-hidden", "true"); at.grid.append(here);}
    here.classList.toggle("is-lands", at.lands);
    Object.assign(here.style, {left: `${at.box.l}px`, top: `${at.box.t}px`, width: `${at.box.w}px`, height: `${at.box.h}px`});
  }
  function handDragLift(x, y) {
    const d = handDrag, c = d && findCard(d.id); if (!c || d.lifted) return;
    clearTimeout(d.hold); d.lifted = true; peek(null); closeCardMenu(false);
    const box = d.el.getBoundingClientRect(); d.w = box.width; d.h = box.height;
    /* On the mat a card is cut short, and turned when it is tapped: it is held whole and upright. */
    if (d.from !== "hand") {d.w = Math.max(72, Math.min(box.width, box.height)); d.h = d.w * 1.4;}
    const ghost = document.createElement("div");
    ghost.className = "cm-hand-ghost"; ghost.setAttribute("aria-hidden", "true"); ghost.dataset.card = String(d.id);
    ghost.style.width = `${d.w}px`; ghost.style.height = `${d.h}px`;
    ghost.innerHTML = `<span class="cm-hand-ghost-name">${e(c.name || "")}</span>${c.name ? `<img src="${e(pictureOf(c.name, c))}" alt="" draggable="false" referrerpolicy="no-referrer">` : ""}<span class="cm-hand-ghost-tag"></span>`;
    document.body.append(ghost); d.ghost = ghost;
    document.body.classList.add("cm-hand-dragging");
    handDragPaint(x, y);
  }
  function handDragEnd() {
    const d = handDrag; if (!d) return;
    clearTimeout(d.hold); d.ghost?.remove(); handDrag = null; clearHandMarks();
    document.body.classList.remove("cm-hand-dragging");
    removeEventListener("pointermove", handDragMove, true); removeEventListener("pointerup", handDragUp, true); removeEventListener("pointercancel", handDragCancel, true);
    if (d.lifted) handClickGuard = true;   /* the click that ends the drag is not a press on the card (until the next press) */
  }
  function handDragMove(event) {
    const d = handDrag; if (!d || event.pointerId !== d.pointerId) return;
    if (!d.touch && event.buttons === 0) return handDragEnd();   /* let go where the page could not hear it: the card goes back */
    if (d.lifted) return handDragPaint(event.clientX, event.clientY);
    const far = Math.hypot(event.clientX - d.x, event.clientY - d.y);
    if (d.touch) {if (far > 10) handDragEnd(); return;}           /* a finger that moved before the hold is a swipe */
    if (far >= HAND_LIFT) handDragLift(event.clientX, event.clientY);
  }
  function handDragUp(event) {
    const d = handDrag; if (!d || event.pointerId !== d.pointerId) return;
    if (!d.lifted) return handDragEnd();                           /* a press with no drag stays the press it always was */
    const at = dropAt(event.clientX, event.clientY), id = d.id, key = String(id), own = handMatUnder(event.clientX, event.clientY)?.own;
    handDragEnd();
    if (at.kind === "refused") {if (own || d.from === "field") C.notice(at.say, true); return;}
    if ((at.kind === "play" || at.kind === "aim") && view.revision !== d.revision) {C.notice(d.from === "hand" ? "The game moved on while you held the card. It is back in your hand; drop it again." : "The game moved on while you held the card. Drop it again.", true); return;}
    if (at.kind === "play") {const el = draggedEl(d); if (el) actions["board-card"](el, {detail: 1}); return;}   /* the very path pressing it takes */
    if (at.kind === "aim") return beginChoice(id, null, null, draggedEl(d), at.aim);
    if (at.kind === "hand") return reorderHand(id, at.target, at.after);
    if (at.kind === "attack") {const ui = attackState(attacking()); ui.target = at.key; ui.open.add(Number(at.key.split(":")[0])); return void attackSend(id);}
    if (at.kind === "home") return attackBack(id);
    if (at.kind === "block") return draftBlock(at.index);
    if (at.kind === "unblock") {for (const i of at.indices) draftBlock(i); return;}
    if (at.kind === "spot") return placeCards(at.ids, at.x, at.y, at.snap);
    if (at.kind === "row") {
      if (at.row.el && at.row.name === d.section) return reorderCard(at.row.el, key, at.target, at.after);
      moveToRow(key, at.row, at.target, at.after, membersOf(draggedEl(d) || d.el));
    }
  }
  function handDragCancel(event) {if (handDrag && event.pointerId === handDrag.pointerId) handDragEnd();}
  addEventListener("pointerdown", event => {
    handClickGuard = false;
    /* Ctrl, Alt and Cmd with a drag stretch the table and size its cards. */
    if (handDrag || event.button !== 0 || !view || event.isPrimary === false || event.ctrlKey || event.altKey || event.metaKey) return;
    /* The quick tab of a small card covers its middle: a mouse that moves off a press there takes the card. A finger held on it presses it, as ever. */
    const at = event.target.closest?.(".cm-bcard[data-card]") || (event.pointerType === "touch" ? null : cardUnder(event.target.closest?.(".cm-undo-drawer"))); if (!at) return;
    const from = at.matches(HAND_CARD) ? "hand" : at.matches(FIELD_CARD) ? "field" : at.matches(PILE_CARD) ? "pile" : null, id = Number(at.dataset.card);
    if (!from || from === "pile" && at.closest("[data-zone]")?.dataset.zone !== "command" && !optionsFor(id).some(o => ["play-land", "cast"].includes(o.act))) return;
    /* An attached card is dragged to move it to another; a card that is no longer attached has a place of its own. */
    const section = at.hasAttribute("data-arrange-card") ? at.closest("[data-card-section]")?.dataset.cardSection ?? null : null;
    handDrag = {el: at, id, from, section, pointerId: event.pointerId, x: event.clientX, y: event.clientY, lifted: false, touch: event.pointerType === "touch", revision: view.revision, hold: null, ghost: null};
    if (handDrag.touch) handDrag.hold = setTimeout(() => {if (handDrag) handDragLift(handDrag.x, handDrag.y);}, HAND_HOLD);
    addEventListener("pointermove", handDragMove, true); addEventListener("pointerup", handDragUp, true); addEventListener("pointercancel", handDragCancel, true);
  }, true);
  addEventListener("click", event => {if (handClickGuard && event.detail !== 0) {handClickGuard = false; event.stopImmediatePropagation(); event.preventDefault();}}, true);
  /* A finger held on a card is a lift, not the browser's long-press menu. */
  addEventListener("contextmenu", event => {if (handDrag?.touch) event.preventDefault();}, true);
  /* A held finger drags the card, not the page. */
  document.addEventListener("touchmove", event => {if (handDrag?.lifted && event.cancelable) event.preventDefault();}, {passive: false, capture: true});
  /* Escape mid-drag puts it back, ahead of every other Escape. */
  addEventListener("keydown", event => {
    if (event.key !== "Escape" || !handDrag?.lifted) return;
    event.preventDefault(); event.stopImmediatePropagation(); handDragEnd();
  }, true);
  addEventListener("blur", () => {if (handDrag?.lifted) handDragEnd();});
  actions["board-line-up"] = () => lineUp();
  actions["board-snap"] = () => {keep(SNAP_KEY, snapping() ? "off" : "on"); draw();};
  /* A placed card moved a step by the keyboard: snapped, to the next cell that way with no card placed in it; free, a little. Either way only where a
     pointer reaches it: past the hand, never under it, and not at all where there is no such place that way. */
  function stepPlaced(el, step) {
    const lands = !!el.closest(".cm-board-placed.is-lands"), own = el.closest(".cm-placed"), grid = el.closest(".cm-mat-grid"), ids = membersOf(el);
    const w = el.offsetWidth, h = el.offsetHeight, zone = placeZone(grid, lands, w, h), snap = snapping(), stands = {l: own.offsetLeft, t: own.offsetTop + own.offsetHeight - h};
    let way;
    if (snap) {
      const others = [...own.parentElement.querySelectorAll(":scope>.cm-placed")].filter(o => o !== own).map(o => ({l: o.offsetLeft, t: o.offsetTop, w: o.offsetWidth, h: o.offsetHeight}));
      const at = nearest(zone.cells, stands.l + w / 2, stands.t + h / 2), far = cell => Math.abs(cell.c - at.c) + Math.abs(cell.r - at.r);
      way = zone.cells.filter(cell => step[0] ? cell.r === at.r && (cell.c - at.c) * step[0] > 0 : cell.c === at.c && (cell.r - at.r) * step[1] > 0).filter(freeOf(others)).sort((a, b) => far(a) - far(b));
    } else {
      const inside = (n, most) => Math.max(0, Math.min(most, n));
      way = Array.from({length: 25}, (_, i) => ({l: inside(stands.l + step[0] * .04 * zone.W * (i + 1), zone.W - w), t: inside(stands.t + step[1] * .08 * zone.H * (i + 1), zone.H - h), w, h}));
    }
    const to = way.find(inSight(grid, {...zone, cells: way}));
    if (to) placeCards(ids, (to.l + w / 2) / zone.W, (to.t + h / 2) / zone.H, snap);
  }
  /* M PICKS UP THE CARD WITH THE FOCUS (ROB-770): it stands on its own where it is, the arrows move it, Enter leaves it there and Escape puts it back as it was. */
  const carriedEl = () => carry && [...document.querySelectorAll("#cm-board .cm-placed .cm-bcard[data-card]")].find(el => membersOf(el).some(id => String(id) === carry.id));
  const letCarryGo = () => {carry = null; document.querySelectorAll("#cm-board .is-carried").forEach(el => el.classList.remove("is-carried"));};
  function endCarry(back) {
    const was = carry; if (!was) return;
    carry = null; if (back) saveSpots(was.was);
    draw(); [...document.querySelectorAll(FIELD_CARD)].find(el => membersOf(el).some(id => String(id) === was.id))?.focus({preventScroll: true});
    say(back ? `${was.name} is back where it was.` : `${was.name} stays there.`);
  }
  addEventListener("keydown", event => {
    if (!view || event.ctrlKey || event.metaKey || event.altKey) return;
    const active = document.activeElement, step = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[event.key];
    const letterM = event.key === "M" || event.key.toUpperCase() === "M";   /* M as Help writes it, with or without Shift */
    if (carry) {
      const el = carriedEl();
      if (!el || active !== el && active !== document.body) return letCarryGo();   /* the focus went elsewhere: it stays where it is */
      if (!step && !letterM && !["Enter", " ", "Escape"].includes(event.key)) return;
      event.preventDefault(); event.stopImmediatePropagation();
      if (!step) return endCarry(event.key === "Escape");
      stepPlaced(el, step); carriedEl()?.focus({preventScroll: true}); return;
    }
    if (!letterM || !canPlace() || view.spectator === true || !active?.matches?.(FIELD_CARD) || !active.hasAttribute("data-arrange-card")) return;
    const c = findCard(Number(active.dataset.card)), grid = active.closest(".cm-mat.is-you .cm-mat-grid"); if (!c || !grid || c.controller !== view.seat) return;
    event.preventDefault(); event.stopImmediatePropagation(); peek(null);
    const lands = c.types.includes("Land"), zone = placeZone(grid, lands, active.offsetWidth, active.offsetHeight), box = boxIn(grid, active), ids = membersOf(active);
    carry = {id: String(ids[0]), name: c.name || "The card", was: spots().map(p => [...p])};
    if (active.closest(".cm-board-placed")) draw();
    else {const at = spotIn(zone, active, grid, lands, box.l - zone.l + box.w / 2, box.t - zone.t + box.h / 2); placeCards(ids, at.x, at.y, at.snap);}
    carriedEl()?.focus({preventScroll: true});
    say(`Moving ${carry.name}. Arrow keys move it, Enter leaves it there, Escape puts it back.`);
  }, true);
  addEventListener("pointerdown", () => {if (carry) letCarryGo();}, true);
  /* THE KEYBOARD'S WAY (Shift + Alt: Alt + Left alone is the browser's Back; Rob, 2026-10-27): along a row or the hand; up and down
     between the battlefield's rows; a card that stands on its own moves a step any way. */
  document.addEventListener("keydown", event => {
    const el = event.target.closest?.("[data-arrange-card], [data-hand-card]"), step = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[event.key];
    if (!el || !step || !event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey || !view) return;
    const id = el.dataset.card, right = step[0] > 0, refocus = selector => [...document.querySelectorAll(selector)].find(x => x.dataset.card === id)?.focus({preventScroll: true});
    if (el.hasAttribute("data-hand-card")) {
      if (!step[0]) return;
      event.preventDefault();
      const cards = myHand(), i = cards.findIndex(c => String(c.cardId) === id), to = cards[i + step[0]];
      if (i >= 0 && to) {reorderHand(id, to.cardId, right); refocus(HAND_CARD);}
      return;
    }
    const section = el.closest("[data-card-section]"), name = section.dataset.cardSection, [seat, area] = name.split(":");
    if (area.startsWith("placed")) {event.preventDefault(); stepPlaced(el, step); refocus(FIELD_CARD); return;}
    if (step[1]) {
      const other = step[1] < 0 ? "creatures" : "others";
      if (!BATTLE_ROW.test(name) || area === other || !isYou(Number(seat))) return;
      event.preventDefault(); moveToRow(id, {name: `${seat}:${other}`, el: section.closest(".cm-board-field").querySelector(`[data-card-section="${seat}:${other}"]`)}, null, false); refocus(FIELD_CARD); return;
    }
    event.preventDefault();
    const cards = [...section.querySelectorAll("[data-arrange-card]")], to = cards[cards.indexOf(el) + step[0]];
    if (to) {reorderCard(section, id, to.dataset.card, right); el.focus({preventScroll: true});}
  });
  document.addEventListener("dragstart", event => {
    const handle = event.target.closest?.("[data-module-drag]"); if (!handle || !paneEditing) return;
    event.dataTransfer.setData("application/x-crankmagic-module", handle.dataset.moduleDrag);
    event.dataTransfer.effectAllowed = "move";
  });
  document.addEventListener("dragover", event => {
    if (event.target.closest?.(".cm-stage-module") && event.dataTransfer.types.includes("application/x-crankmagic-module")) {
      event.preventDefault(); event.dataTransfer.dropEffect = "move";
    }
  });
  document.addEventListener("drop", event => {
    const target = event.target.closest?.(".cm-stage-module"), id = event.dataTransfer?.getData("application/x-crankmagic-module");
    if (!target || !id || !paneEditing) return;
    event.preventDefault();
    const side=target.closest("[data-module-side]").dataset.moduleSide, ids = paneModules(side); if (!ids.includes(id) || id === target.dataset.module) return;
    ids.splice(ids.indexOf(id), 1);
    const box = target.getBoundingClientRect(), after = event.clientY > box.top + box.height / 2;
    ids.splice(ids.indexOf(target.dataset.module) + Number(after), 0, id);
    savePaneModules(ids,side);
  });
  actions["board-stage-rail"] = () => {stageRail = !stageRail; keep(RAIL_KEY, stageRail ? "open" : "shut"); if (phone() && stageRail) {stageSide = false; chatOpen = false;} draw();};
  actions["board-camera"] = () => {cameraOpen = !cameraOpen; tableMenuOpen = false; draw();};
  /* CAMERA ▾ CLOSES ON A PRESS ANYWHERE OUTSIDE IT (Rob, 2026-10-25), as Profile and History do. Taken out where it is,
     not by a redraw, so the press still reaches what it was on; caught on the way down, so a card's own handler that
     stops the press does not keep it open. */
  document.addEventListener("pointerdown", (event) => {
    if (!cameraOpen || !document.getElementById("cm-board") || document.querySelector("#cm-dialog[open]")) return;
    if (event.target?.closest?.(".cm-stage-camera")) return;
    cameraOpen = false;
    for (const menu of document.querySelectorAll("#cm-board .cm-stage-camera>div")) menu.remove();
    for (const button of document.querySelectorAll("#cm-board [data-action=board-camera]")) button.setAttribute("aria-expanded", "false");
  }, true);
  /* Empty table ground adjusts tilt only. Card, hand, module and scroll gestures keep their own handlers. */
  document.addEventListener('pointerdown',event=>{
    if(event.button!==0||!event.target.matches?.('.cm-stage-canvas, .cm-stage-region'))return;
    const region=event.target.closest('.cm-stage-region'),host=region.closest('.cm-board');
    foldFight();const start={y:event.clientY,tilt:camera.tilt};
    region.setPointerCapture(event.pointerId);
    const move=next=>{
      if(next.pointerId!==event.pointerId)return;
      camera.tilt=Math.max(0,Math.min(TILT_MAX,start.tilt-(next.clientY-start.y)*.4));
      fitStage(host);
      const slider=host.querySelector('[data-stage-camera="tilt"]');if(slider){slider.value=Math.round(camera.tilt);slider.nextElementSibling.textContent=`${Math.round(camera.tilt)}°`;}
    };
    const end=next=>{
      if(next.pointerId!==event.pointerId)return;
      region.removeEventListener('pointermove',move);region.removeEventListener('pointerup',end);region.removeEventListener('pointercancel',end);
      keep(TILT_KEY,String(Math.round(camera.tilt)));
    };
    region.addEventListener('pointermove',move);region.addEventListener('pointerup',end);region.addEventListener('pointercancel',end);
  });
  document.addEventListener("input", (event) => {
    const el = event.target.closest?.("[data-stage-camera]"); if (!el) return;
    foldFight(); const key = el.dataset.stageCamera; camera[key] = Number(el.value);
    el.parentElement.querySelector("output").textContent = `${el.value}${key === "tilt" ? "°" : "%"}`;
    fit();
  });
  document.addEventListener("change", (event) => {
    const el = event.target.closest?.("[data-stage-camera]");
    if (el && el.dataset.stageCamera === "zoom" && maxCamera) return;   /* a maximized mat's zoom is its own while it lasts: what is kept is the zoom it gives back */
    if (el) keep(el.dataset.stageCamera === "tilt" ? TILT_KEY : el.dataset.stageCamera === "cards" ? "cm-stage-card-size-v2" : "cm-board-zoom-v2", el.value);
  });
  document.addEventListener("visibilitychange", () => {if (attached && view && !document.hidden) fit();});
  /* THE 3D CAMERA BY HAND (Rob, 2026-10-25). The wheel zooms; a mat dragged moves the view across the table ("Keep [tilt]
     as is for when clicking empty table, and implement this left-drag pan the camera function when left clicking on the
     mat"); a right button held looks at a place (CrankStage.look, the head look). Cards, rows that scroll and the
     overlays keep their own gestures. Every motion moves the one camera (CrankStage.geometry), so the cards stay on the
     table. */
  const HOLD_MS = 200;
  const OVERLAYS = ".cm-stage-camera, .cm-board-ask, .cm-stage-actions, #cm-card-menu, #cm-pile-list, .cm-mat-handle, input, select, textarea";
  let lastPress = null, hold = null, zoomKeep = null, letGoAt = -Infinity;
  document.addEventListener("pointerdown", (event) => {lastPress = {at: performance.now(), button: event.button, type: event.pointerType};}, true);
  /* Plane pixels moved, the view kept over the table. */
  function panBy(dx, dy) {
    foldFight();
    const r = document.querySelector("#cm-board .cm-stage-region")?.getBoundingClientRect(), most = stageGeom?.panMost;   /* a flat stage's own: as far as its mat runs */
    const w = most ? most[0] : (r?.width || 0) / 2, h = most ? most[1] : (r?.height || 0) * .44;
    camera.pan = {x: Math.max(-w, Math.min(w, camera.pan.x + dx)), y: Math.max(-h, Math.min(h + (stageGeom?.reach || 0), camera.pan.y + dy))};
  }
  /* THE WHEEL'S ZOOM GLIDES (ROB-700; Rob, 2026-12-25: "can we make the scroll when zooming in and out with the scroll wheel smooth scroll?"). A turn of the
     wheel names the zoom to reach (`target`), and the board goes there over a few frames, quickly at first and slowing as it arrives (ZOOM_GLIDE_MS is the
     time in which it covers about two thirds of what is left, counted in ratios so 50% to 100% takes as long as 100% to 200%). At every frame the place under
     the pointer stays under it, as it did at every turn. The zoom it ends at is the one a turn gave before, to the last digit: the last frame sets it, or the timer below. With
     Reduce motion on there is no glide: a turn lands at once, as it always did. Anything else that sets the zoom while it glides (Camera's slider, Reset, Max,
     a look held with the right button) ends the glide where it is. While one is under way the board says so (`data-zoom-glide` on #cm-board), for a
     suite to wait on.
     IT ARRIVES ON TIME. A glide is over ZOOM_GLIDE_MOST ms after the wheel's last turn, however slowly the machine draws: a timer lands it on the zoom the
     turn gave, frame or no frame. (A 3D board drawn without a graphics card takes a tenth of a second and more over a frame, far more on a busy machine,
     and one long frame can come on any machine; left to its frames such a glide ran on for half a second and more, and whatever read the zoom soon after
     the turn read a zoom still on its way.) A machine that draws no frame in that time shows the zoom land in one step, as it did before there was a
     glide. */
  const ZOOM_GLIDE_MS = 36, ZOOM_GLIDE_MOST = 200;
  let zoomGlide = null, zoomFrame = 0, zoomTimer = null;
  const glideEnd = () => {zoomGlide = null; cancelAnimationFrame(zoomFrame); zoomFrame = 0; clearTimeout(zoomTimer); delete document.getElementById("cm-board")?.dataset.zoomGlide;};
  /* A glide no longer stands: something else set the zoom, or the board it was on has gone. */
  const glideOver = (g, host) => g.at !== camera.zoom || !view || !host?.querySelector(".cm-stage-region") || !globalThis.CrankStage;
  function zoomAt(host, next, x, y) {
    const before = CrankStage.pick(x, y);
    camera.zoom = next; fitStage(host);
    const after = before && CrankStage.pick(x, y);
    if (after) {panBy(before.world[0] - after.world[0], after.world[2] - before.world[2]); fitStage(host);}
    const slider = host.querySelector('[data-stage-camera="zoom"]');
    if (slider) {slider.value = Math.round(camera.zoom); slider.parentElement.querySelector("output").textContent = `${Math.round(camera.zoom)}%`;}
  }
  function zoomStep(now) {
    const g = zoomGlide, host = document.getElementById("cm-board");
    zoomFrame = 0;
    if (!g) return;
    if (glideOver(g, host)) {glideEnd(); return;}
    /* By the clock, not by the frame: a machine that draws slowly takes fewer, larger steps and arrives in the same time. */
    const dt = Math.max(0, now - g.last), k = 1 - Math.exp(-dt / ZOOM_GLIDE_MS);
    g.last = now;
    let z = camera.zoom * Math.pow(g.target / camera.zoom, k);
    const there = Math.abs(Math.log(g.target / z)) < .002;
    if (there) z = g.target;
    zoomAt(host, z, g.x, g.y); g.at = camera.zoom;
    if (there) glideEnd(); else zoomFrame = requestAnimationFrame(zoomStep);
  }
  /* The glide's time is up: it lands, whatever frames there were. */
  function zoomLand() {
    const g = zoomGlide, host = document.getElementById("cm-board");
    if (!g) return;
    if (!glideOver(g, host)) zoomAt(host, g.target, g.x, g.y);
    glideEnd();
  }
  /* The wheel zooms toward the place under the pointer, the Camera's Zoom slider following and the zoom kept on this
     device as the slider keeps it. Over a row of cards that scrolls the wheel scrolls it, as it did (R3); with ⌘ or Ctrl
     (a trackpad's pinch arrives as one) it zooms there too. ⌘/Ctrl + and − still size the cards. */
  document.addEventListener("wheel", (event) => {
    const region = event.target.closest?.("#cm-board .cm-stage-region");
    if (event.defaultPrevented || !region || !view || !hud() || !globalThis.CrankStage || event.target.closest(OVERLAYS)) return;
    if (event.target.closest("[data-zone-scroll]") && !event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    const host = region.closest("#cm-board"), unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? region.clientHeight : 1;
    foldFight();   /* the fight's camera becomes the player's own before a turn of the wheel reads the zoom (ROB-369) */
    /* A step is taken from where the zoom is going, not from where it has got to: a trackpad's many fine steps add up to one place to reach, and are not eased twice. */
    const gliding = zoomGlide && zoomGlide.at === camera.zoom ? zoomGlide : null, from = gliding ? gliding.target : camera.zoom;
    const next = Math.max(zoomLeast(), Math.min(CAMERA_MAX, from * Math.exp(-(event.deltaY || event.deltaX) * unit * .0015)));
    if (next === from) return;
    if (reduced()) {glideEnd(); zoomAt(host, next, event.clientX, event.clientY);}
    else {
      host.dataset.zoomGlide = "";
      zoomGlide = {target: next, x: event.clientX, y: event.clientY, at: camera.zoom, last: gliding ? gliding.last : performance.now()};
      if (!zoomFrame) zoomFrame = requestAnimationFrame(zoomStep);
      clearTimeout(zoomTimer); zoomTimer = setTimeout(zoomLand, ZOOM_GLIDE_MOST);
    }
    clearTimeout(zoomKeep); if (!maxCamera) zoomKeep = setTimeout(() => keep("cm-board-zoom-v2", String(Math.round(camera.zoom))), 250);   /* a maximized Focus's zoom is for now only; a glide is over by then (ZOOM_GLIDE_MOST), so this is the zoom the turn gave */
  }, {passive: false});
  /* THE PEEK (Rob, 2026-10-28, Focus's own of 3D's "right-click and hold to look down over a section"): holding the right button on a board moves the view over it,
     then zooms in; letting go returns the view to where it was. On two planes (across and up the table, then the zoom), the camera's tilt having no place on a flat table. */
  let peeking = null;
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  function tween(from, to, ms, apply, done) {
    const t0 = performance.now(), quick = globalThis.CrankMotion?.reduced?.() || ms <= 0;
    const step = (now) => {
      if (!peeking) return;
      const t = quick ? 1 : Math.min(1, (now - t0) / ms), k = ease(t);
      apply(Object.fromEntries(Object.keys(from).map((key) => [key, from[key] + (to[key] - from[key]) * k])));
      if (t < 1) peeking.frame = requestAnimationFrame(step); else done?.();
    };
    peeking.frame = requestAnimationFrame(step);
  }
  const setView = (host, v) => {camera.zoom = v.zoom; camera.pan = {x: v.x, y: v.y}; fitStage(host);};
  document.addEventListener("pointerdown", (event) => {
    if (event.button !== 2 || peeking || !view || !hud() || stageEnabled() || !globalThis.CrankStage || !stageGeom?.center) return;
    if (event.target.closest?.(".cm-bcard, button, a, input, select, textarea, [role=separator], #cm-card-menu, .cm-stage-camera, .cm-stage-actions")) return;
    const region = event.target.closest?.("#cm-board .cm-stage-region"), board = event.target.closest?.(".cm-stage-slot, .cm-stage-rear");
    if (!region || !board) return;
    const host = region.closest("#cm-board"), box = board.getBoundingClientRect(), mid = CrankStage.pick(box.left + box.width / 2, box.top + box.height / 2);
    if (!mid) return;
    event.preventDefault();
    const home = {zoom: camera.zoom, x: camera.pan.x, y: camera.pan.y}, [cx, cy] = stageGeom.center;
    /* the board's own size on the plane, and the room the drawers and the hand leave it */
    const bw = box.width / (home.zoom / 100), bh = box.height / (home.zoom / 100), rr = region.getBoundingClientRect();
    const roomW = rr.width - gutter.left - gutter.right, roomH = rr.height - (host.querySelector(":scope > .cm-stage-hand")?.offsetHeight || 0);
    const target = {zoom: Math.min(CAMERA_MAX, Math.max(home.zoom * 1.6, 100 * Math.min(roomW * .96 / bw, roomH * .96 / bh))), x: 0, y: mid.y - cy};
    target.x = mid.x - cx - ((gutter.left - gutter.right) / 2) / (target.zoom / 100);   /* centered between the drawers' gutters, not on the window */
    peeking = {home, host, frame: 0};
    region.classList.add("is-peeking");
    /* over first, then in */
    tween({x: home.x, y: home.y}, {x: target.x, y: target.y}, 180, (v) => setView(host, {zoom: home.zoom, ...v}), () => tween({zoom: home.zoom}, {zoom: target.zoom}, 220, (v) => setView(host, {zoom: v.zoom, x: target.x, y: target.y})));
  }, true);
  function endPeek() {
    if (!peeking) return;
    const {home, host} = peeking; cancelAnimationFrame(peeking.frame);
    const now = {zoom: camera.zoom, x: camera.pan.x, y: camera.pan.y};
    document.querySelector("#cm-board .cm-stage-region")?.classList.remove("is-peeking");
    const gone = peeking; peeking = {...gone, frame: 0};
    tween(now, home, 200, (v) => setView(host, v), () => {peeking = null;});
  }
  for (const type of ["pointerup", "pointercancel"]) document.addEventListener(type, (event) => {if (event.button === 2 || type === "pointercancel") endPeek();}, true);
  addEventListener("blur", endPeek);
  document.addEventListener("contextmenu", (event) => {if (peeking) event.preventDefault();}, true);
  /* A mat dragged with the left button moves the view across the table: the place taken hold of stays under the pointer.
     Empty table still tilts (above); a card, a button or a row that scrolls keeps its own drag. */
  document.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || event.pointerType === "touch" || !view || !hud() || !globalThis.CrankStage) return;
    const mat = event.target.closest?.("#cm-board .cm-stage-region .cm-mat");
    /* a bar between a mat's rows (the land and the battlefield) is dragged on its own: it resizes them, and the table stays */
    if (!mat || event.target.closest(`.cm-bcard, button, a, [role=button], [data-zone-scroll], [data-drag], [draggable=true], ${OVERLAYS}`)) return;
    event.preventDefault();
    const region = mat.closest(".cm-stage-region"), host = region.closest("#cm-board"), start = {x: event.clientX, y: event.clientY};
    let grab = null;
    const move = (next) => {
      if (next.pointerId !== event.pointerId) return;
      if (!grab) {
        if (Math.hypot(next.clientX - start.x, next.clientY - start.y) < 4) return;
        grab = CrankStage.pick(start.x, start.y); if (!grab) return;
        host.querySelector(".cm-stage-region")?.classList.add("is-panning");
      }
      const under = CrankStage.pick(next.clientX, next.clientY); if (!under) return;
      panBy(grab.world[0] - under.world[0], under.world[2] - grab.world[2]); fitStage(host);
    };
    const end = (next) => {
      if (next.pointerId !== event.pointerId) return;
      host.querySelector(".cm-stage-region")?.classList.remove("is-panning");
      removeEventListener("pointermove", move); removeEventListener("pointerup", end); removeEventListener("pointercancel", end);
    };
    addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", end);
  });
  /* A right press on the 3D table: let go before HOLD_MS, it is a click (a card's menu); held, the camera looks at the place
     under the pointer -- on a card, a mat or the bare table -- until it is let go, and then looks back. Moved while held,
     the head turns after the pointer. */
  document.addEventListener("pointerdown", (event) => {
    if (event.button !== 2 || event.pointerType === "touch" || !view || !stageEnabled() || !globalThis.CrankStage) return;
    if (!event.target.closest?.("#cm-board .cm-stage-region") || event.target.closest(OVERLAYS)) return;
    if (hold) clearTimeout(hold.timer);
    const el = event.target.closest(".cm-bcard[data-card]");
    const h = hold = {id: event.pointerId, card: el ? Number(el.dataset.card) : null, el, x: event.clientX, y: event.clientY, looking: false};
    /* Let go anywhere, even outside the window, and the camera still looks back. */
    try {document.documentElement.setPointerCapture(event.pointerId);} catch {/* the release still arrives inside the window */}
    h.timer = setTimeout(() => {if (hold !== h) return; h.looking = true; peek(null); closeCardMenu(false); foldFight(); CrankStage.look(h.x, h.y);}, HOLD_MS);
  });
  /* Before the look starts, the place it will look at follows the pointer; once it looks, the pointer turns the head: by
     how far, and which way, it has gone from the place held (CrankStage.steer). */
  addEventListener("pointermove", (event) => {
    if (!hold || event.pointerId !== hold.id) return;
    if (!hold.looking) {hold.x = event.clientX; hold.y = event.clientY;}
    else globalThis.CrankStage?.steer?.(event.clientX - hold.x, event.clientY - hold.y);
  });
  function letGo(event) {
    if (!hold || (event.pointerId !== undefined && event.pointerId !== hold.id) || (event.type === "pointerup" && event.button !== 2)) return;
    const h = hold; hold = null; clearTimeout(h.timer); letGoAt = performance.now();
    if (h.looking) globalThis.CrankStage?.unlook();
    else if (h.card !== null && event.type === "pointerup" && view) {lastPress = {at: performance.now(), button: 2, type: "mouse"}; openCardMenu(h.card, {x: event.clientX, y: event.clientY}, h.el);}
  }
  addEventListener("pointerup", letGo); addEventListener("pointercancel", letGo); addEventListener("blur", () => letGo({type: "blur"}));
  actions["board-camera-center"] = () => {camera.pan = {x: 0, y: 0}; fit();};
  /* RESET (Rob, 2026-10-26: "a basic, 'reset' text hyperlinked that when clicked resets all of the camera settings to
     default", beside View seats, for the old ⌖ icon): tilt, zoom and the view's place, the card and hand sizes, the
     table's length, the card spacing and HUD text all go back to their defaults, and this device forgets them. The view (Focus, 3D)
     and the appearance are choices, not camera settings, and stay. */
  actions["board-camera-reset"] = () => {
    for (const k of [TILT_KEY, "cm-board-tilt-v4", "cm-board-tilt-v2", "cm-board-zoom-v2", "cm-stage-card-size-v2", ...Object.values(OTHERS_KEYS), REACH_KEY, AREA_KEY, SCALE_KEY.board, SCALE_KEY.hand, HUD_KEY, "cm-board-spacing", MAT_RECT_KEY, MAT_SIDE_KEY, SNAP_KEY]) {try {localStorage.removeItem(k);} catch {/* nothing kept */}}
    matRect = null; matSide = null; if (maxCamera) maxCamera = {zoom: 100, pan: {x: 0, y: 0}};
    reachSet = false; Object.assign(camera, {tilt: TILT_DEFAULT, zoom: 100, cards: 100, pan: {x: 0, y: 0}, boards: 100, foes: 100, reach: reachDefault(), area: areaRange()[1]}); hudPreview = null; handLive = null; spacingPreview = null;
    const host = document.getElementById("cm-board"); applyScales(host); applyHud(host); applySpacing(host); draw();
  };
  /* RESTORE PLAY DEFAULTS (ROB-699; Rob, 2026-12-25: "This resets all Play settings, not decks or data."). Settings' Play
     card forgets every Play key this device keeps and empties the Play preferences, then calls this so a board already open
     takes the defaults without a reload: what the board holds in memory (the view, the camera, Max and the Focus mat's size
     (ROB-697), the appearance, the left drawer, the life list, the sound) goes back to the code's own defaults, the room is told
     the turn's stops again, and the camera reset above redraws. Cards moved by hand in a game go back to where the board
     lays them (Rob, ROB-699: "To both"), so what the board holds of them is let go too. */
  C.playDefaultsLive = () => {
    setMatMax(false);
    mode = "full"; if (view) focus = view.seat;
    appearance.background = "";
    cardRows.clear(); cardSpots.clear();
    stageRail = railAtFirst(); lifeShut = false; matPreview = null; historyTextPreview = null; historyTextOpen = false;
    if (audio && globalThis.CrankAudio?.DEFAULTS) {const d = CrankAudio.DEFAULTS; audio.setBusVolume("sfx", d.sfx); audio.setBusVolume("bgm", d.bgm); audio.setMuted(d.muted);}
    C.setCardScale?.(C.cardScale(), {save: false});
    globalThis.CrankStage?.landMotionKept?.();
    prefer();
    applyHistoryText(document.getElementById("cm-board"));
    actions["board-camera-reset"]();
  };
  /* FOCUS'S MAT BY A CORNER OR A SIDE (ROB-697): the handle's own edge, or two edges, follow the pointer and the opposite ones stay, between the least a mat may
     be and twice its room; its top never goes above the room's (under the others' row). The pointer's travel on the screen is divided by the stage's zoom, since
     the rectangle is measured before it. The press is not stopped: to everything else that listens for one it is a press like any other (History, Camera's menu
     and a card's menu shut on it), and the board's own drags pass a handle by (OVERLAYS). Kept when let go; a double click gives the fitted size back. */
  document.addEventListener("pointerdown", (event) => {
    const handle = event.target.closest?.("#cm-board .cm-mat-handle");
    if (!handle) {if (event.target.closest?.("#cm-board")) document.body.classList.add("cm-pointer-held"); return;}   /* any other press: the handles stand aside until it is let go, so a card dropped at the mat's edge lands on the mat */
    if (event.button !== 0 || !view || mode !== "focus") return;
    const from = matRectDrawn(); if (!from) return;
    event.preventDefault();
    const region = handle.closest(".cm-stage-region"), edge = handle.dataset.edge, z = stageGeom.sx || 1, lim = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const [leastW, leastH] = stageGeom.least, mostW = Math.max(stageGeom.most[0], from.w), mostH = Math.max(stageGeom.most[1], from.h);   /* a mat already past the most (a smaller window since) is not pulled in by a touch */
    let moved = false;
    region.classList.add("is-resizing");
    const move = (next) => {
      if (next.pointerId !== event.pointerId) return;
      const dx = (next.clientX - event.clientX) / z, dy = (next.clientY - event.clientY) / z, now = {...from};
      if (edge.includes("e")) now.w = lim(from.w + dx, leastW, mostW);
      if (edge.includes("w")) {now.w = lim(from.w - dx, leastW, mostW); now.x = from.x + from.w - now.w;}
      if (edge.includes("s")) now.h = lim(from.h + dy, leastH, mostH);
      if (edge.includes("n")) {now.h = lim(from.h - dy, leastH, Math.min(mostH, from.h + from.y)); now.y = from.y + from.h - now.h;}
      moved = true; setMatRect(now, {save: false});
    };
    const end = (next) => {
      if (next.pointerId !== event.pointerId) return;
      region.classList.remove("is-resizing");
      removeEventListener("pointermove", move); removeEventListener("pointerup", end); removeEventListener("pointercancel", end);
      if (moved && matRect) keep(MAT_RECT_KEY, JSON.stringify(matRect));
    };
    addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", end);
  }, true);
  /* ...and come back once the release has been dealt with: a card's drop reads what is under the pointer as it is let go. */
  for (const type of ["pointerup", "pointercancel"]) addEventListener(type, () => setTimeout(() => document.body.classList.remove("cm-pointer-held"), 0), true);
  addEventListener("blur", () => document.body.classList.remove("cm-pointer-held"));
  document.addEventListener("dblclick", (event) => {if (event.target.closest?.("#cm-board .cm-mat-handle") && matRect) setMatRect(null);});
  document.addEventListener("input", (event) => {const el = event.target.closest?.("#cm-board [data-mat-size]"); if (el) setMatSize(el.dataset.matSize, Number(el.value), {save: false});});
  document.addEventListener("change", (event) => {const el = event.target.closest?.("#cm-board [data-mat-size]"); if (el && matRect) keep(MAT_RECT_KEY, JSON.stringify(matRect));});
  /* THE TABLE BY ITS CORNER (Rob, 2026-10-26: "grab the corner of the table and drag it out to increase it's size
     (maintaining aspect ratio)"): a corner dragged away from the opposite one zooms the table while that opposite corner
     stays where it is, so the table grows toward the pointer. One zoom for both axes keeps its proportions; the Camera's
     Zoom follows and is kept on this device, as the wheel's is. */
  document.addEventListener("pointerdown", (event) => {
    const handle = event.target.closest?.("#cm-board .cm-stage-corner");
    if (!handle || event.button !== 0 || !view || !stageEnabled() || !globalThis.CrankStage || !stageGeom) return;
    event.preventDefault(); event.stopPropagation();
    const region = handle.closest(".cm-stage-region"), host = region.closest("#cm-board"), box = region.getBoundingClientRect(), q = cornerQuad();
    const o = (Number(handle.dataset.corner) + 2) % 4, mx = (q[0] + q[2] + q[4] + q[6]) / 4, my = (q[1] + q[3] + q[5] + q[7]) / 4;
    const anchor = {x: box.left + q[o * 2] + (mx - q[o * 2]) * .03, y: box.top + q[o * 2 + 1] + (my - q[o * 2 + 1]) * .03};
    const grab = CrankStage.pick(anchor.x, anchor.y), d0 = Math.hypot(event.clientX - anchor.x, event.clientY - anchor.y) || 1, z0 = camera.zoom;
    region.classList.add("is-resizing");
    const move = (next) => {
      if (next.pointerId !== event.pointerId) return;
      const z = Math.max(60, Math.min(CAMERA_MAX, z0 * Math.hypot(next.clientX - anchor.x, next.clientY - anchor.y) / d0));
      if (Math.abs(z - camera.zoom) < .05) return;
      camera.zoom = z; fitStage(host);
      const after = grab && CrankStage.pick(anchor.x, anchor.y);
      if (after) {panBy(grab.world[0] - after.world[0], after.world[2] - grab.world[2]); fitStage(host);}
      const slider = host.querySelector('[data-stage-camera="zoom"]');
      if (slider) {slider.value = Math.round(camera.zoom); slider.parentElement.querySelector("output").textContent = `${Math.round(camera.zoom)}%`;}
    };
    const end = (next) => {
      if (next.pointerId !== event.pointerId) return;
      region.classList.remove("is-resizing");
      removeEventListener("pointermove", move); removeEventListener("pointerup", end); removeEventListener("pointercancel", end);
      keep("cm-board-zoom-v2", String(Math.round(camera.zoom)));
    };
    addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", end);
  }, true);

  /* THE CARD'S MENU (Rob, 2026-10-25: "always show as little text instruction as possible, always deferring to visual
     symbols, colors, indicators and short-hand ... But always enough that the basics, e.g. source/cause > action >
     target/effect objects and events are clear and card references always have a very quick path to viewing and reading
     the card"). Its first line is the card -- 🔍 and its name, which opens it to read -- and under it each thing the table
     offers for it now (optionsFor: the room's offers, never one of the board's), as a glyph and the fewest words: ⤓ Play,
     ✦ Cast, ↷ and the mana, ⚡ an ability, ↶ Untap, ↩ To hand, ⚔ an attack, then the way (→ its target, ↷ what pays).
     The whole sentence is its accessible name and its tooltip. A row stages the choice as a click on the card does;
     nothing is sent until Confirm. Drawn with the board, so the rows are always the current offers. A menu: arrows move,
     Escape or Tab closes it, back to the card. */
  let cardMenu = null;
  const MENU = {"undo-play":["↶","Undo"],"play-land": ["⤓", "Play"], cast: ["✦", "Cast"], "activate-mana": ["↷", "Tap for mana"], activate: ["⚡", "Activate"], "undo-mana": ["↶", "Untap"],
    "undo-land": ["↩", "To hand"], "turn-face-up": ["◐", "Face up"], suspend: ["⏳", "Suspend"], "resolve-all": ["⏩", "All"]};
  const menuGlyph = () => {const id = String(view.decision?.id || ""); return id.startsWith("declare-attackers") ? "⚔" : id.startsWith("declare-blockers") || blocking() ? "🛡" : "•";};
  const symbols = (text) => e(text).replace(/\{[^}]+\}/g, (m) => C.mana(m));
  function menuRow(o, c) {
    const [glyph, verb] = MENU[o.act] || [menuGlyph(), ""], undo = ["undo-mana","undo-land","undo-play"].includes(o.act);
    const label = !undo && o.label && o.label !== c.name ? (c.name && o.label.startsWith(c.name) ? o.label.slice(c.name.length).trim() : o.label) : "";
    const detail = undo || !o.detail ? "" : o.detail.replace(/^tapping /, "↷ ").replace(/ · tapping /g, " · ↷ ").replace(o.lean || "\u0000", "").trim();
    const words = [verb && `<b>${e(verb)}</b>`, label && symbols(label), detail && `<small>${symbols(detail)}</small>`].filter(Boolean).join(" ") || (o.act === "activate-mana" ? "<b>mana</b>" : "");
    const lean = o.lean ? ` <span class="cm-lean${o.lean.startsWith("helps") ? " is-helps" : " is-against"}">⚠ ${e(o.lean)}</span>` : "";
    return `<button type="button" role="menuitem" class="cm-card-menu-do" data-action="board-card-menu-do" ${offerAttrs(o)} aria-label="${e(sayFor(o))}" title="${e(sayFor(o))}"${sending ? " disabled" : ""}><i aria-hidden="true">${glyph}</i><span>${words}${lean}</span></button>`;
  }
  /* ONE ROW A KIND, NOT EVERY COMBINATION (ROB-319): a kind of play the card offers one way is its own row (sent at its press when
     it asks nothing more, Rob, 2026-10-27); a land, an undo and each mana ability are always their own rows, each saying what it is
     (a mana row its symbol). Any other kind offered several ways -- modes, targets, costs, payments -- is one row, "✦ Cast · 10
     ways", which opens the pop-up to ask them a layer at a time. The menu listed every mode x target x payment of Vigorbloom
     Charm, the list ROB-319 was made to end; a way with no target is still one of several (the charm's draw mode). */
  function menuEntries(member) {
    const out = [], kinds = new Map();
    for (const o of optionsFor(member.cardId)) {
      if (["activate-mana","play-land","undo-mana","undo-land","undo-play"].includes(o.act)) {out.push(o); continue;}
      if (!kinds.has(o.act)) {kinds.set(o.act, []); out.push({kind: o.act});}
      kinds.get(o.act).push(o);
    }
    return out.map((x) => x.kind === undefined ? menuRow(x, member) : kinds.get(x.kind).length === 1 ? menuRow(kinds.get(x.kind)[0], member) : menuKindRow(x.kind, kinds.get(x.kind).length, member));
  }
  function menuKindRow(act, ways, c) {
    const [glyph, verb] = MENU[act] || [menuGlyph(), ""], said = `${verb || act} ${c.name || ""}: ${ways} ways`.replace(/\s+/g, " ");
    return `<button type="button" role="menuitem" class="cm-card-menu-do is-kind" data-action="board-card-menu-choose" data-card="${c.cardId}" data-act="${e(act)}" aria-label="${e(said)}" title="${e(said)}"${sending ? " disabled" : ""}><i aria-hidden="true">${glyph}</i><span><b>${e(verb)}</b> <small>${ways} ways</small></span></button>`;
  }
  function cardMenuHtml() {
    if (!cardMenu || !view) return "";
    const c = findCard(cardMenu.id) || shownCard(cardMenu.id), opts = optionsFor(cardMenu.id);
    if (!c || (!c.name && !opts.length)) {cardMenu = null; return "";}
    const members=(cardMenu.members || []).map(id=>findCard(id)).filter(Boolean),entries=members.length>1?members:[c];
    const lists = entries.map(menuEntries), named = c.name || "A face-down card", n = lists.reduce((n,l)=>n+l.length,0);
    const rows=entries.map((member,i)=>`${entries.length>1?`<p class="cm-card-menu-copy">Copy ${i+1}${member.tapped?' · tapped':''}</p>`:''}${lists[i].join('')}`).join('');
    return `<div id="cm-card-menu" class="cm-card-menu" role="menu" aria-label="${e(named)}: ${n ? `${n} ${n === 1 ? "action" : "actions"}` : "no actions now"}" style="left:${cardMenu.x}px;top:${cardMenu.y}px">
      ${c.name ? `<button type="button" role="menuitem" class="cm-card-menu-card" data-action="board-card-menu-view" data-card="${c.cardId}" aria-label="Read ${e(c.name)}" title="Read ${e(c.name)}"><img class="cm-card-menu-art" src="${e(pictureOf(c.name, c))}" alt=""><i aria-hidden="true">🔍</i><span>${e(c.name)}</span></button>` : `<span class="cm-card-menu-card" role="none"><i aria-hidden="true">◐</i><span>${e(named)}</span></span>`}
      ${c.name && c.appearance ? `<button type="button" role="menuitem" class="cm-card-menu-card is-original" data-action="board-card-menu-original" data-card="${c.cardId}" aria-label="Read the original ${e(c.name)}, the card it is under this look" title="Original: ${e(c.name)}"><img class="cm-card-menu-art" src="${e(pictureOf(c.name))}" alt=""><i aria-hidden="true">↺</i><span>Original</span></button>` : ""}
      ${pileListRow(c)}${n ? rows : `<p class="cm-card-menu-none" role="none"><i aria-hidden="true">∅</i> ${e(c.why || "No actions now")}</p>`}</div>`;
  }
  /* Kept inside the window, measured once it is drawn. */
  function placeCardMenu() {
    const m = document.getElementById("cm-card-menu");
    if (!m || !cardMenu) return;
    /* Measured from the window's left edge, at its full width: at the right edge it was measured squeezed, then grew over the card it
       is the menu of, so a double click's second press landed on its Cast (ROB-771). */
    m.style.left = "0px";
    const r = m.getBoundingClientRect(),anchor=cardMenu.anchor;
    let x=cardMenu.x,y=cardMenu.y;
    if(anchor && x+r.width>innerWidth-8) {
      if(anchor.left-r.width-4>=8)x=anchor.left-r.width-4;
      else {x=anchor.left;y=anchor.bottom+4+r.height<=innerHeight-8?anchor.bottom+4:anchor.top-r.height-4;}
    }
    x=Math.max(8,Math.min(x,innerWidth-r.width-8));y=Math.max(8,Math.min(y,innerHeight-r.height-8));
    cardMenu.x = x; cardMenu.y = y; m.style.left = `${x}px`; m.style.top = `${y}px`;
  }
  /* Opened at the pointer, or beside the card (the keyboard's way), with the focus on its first offer; closed, the focus
     goes back to the card. */
  function openCardMenu(id, at, el = at instanceof Element ? at : null,members=[]) {
    if(decisionPopup()){actions['board-combat-inspect']({dataset:{card:String(id)}});return;}
    /* A card's own click and its right click open its menu, which commits nothing (Rob, 2026-10-30, choosing between ROB-319's
       pop-up on the first click and the r4 click map of his Oct 21 notes: "Right-click = menu"). The pop-up comes from a row
       that has a real choice to make, or from a double click; a first click that opened it swallowed the second, so a double
       click no longer tapped a land. */
    if (!view || !document.getElementById("cm-board")) return;
    const box = at instanceof Element ? at.getBoundingClientRect() : null;
    cardMenu = {id,members, x: Math.round(box ? box.right + 4 : at.x), y: Math.round(box ? box.top : at.y), from: el?.isConnected ? C.focusKey(el) : null,anchor:box?{left:box.left,right:box.right,top:box.top,bottom:box.bottom}:null};
    peek(null);
    document.getElementById('cm-card-menu')?.remove();
    document.getElementById('cm-board').insertAdjacentHTML('beforeend',cardMenuHtml());placeCardMenu();
    const m = document.getElementById("cm-card-menu");
    if (!m) return;
    (m.querySelector(".cm-card-menu-do:not([disabled])") || m.querySelector("[role=menuitem]"))?.focus({preventScroll: true});
    say(m.getAttribute("aria-label"));
  }
  /* The Actions module's body, where it is drawn open; its contents redrawn alone, not the board. */
  const actionsBodyOf = () => document.querySelector('.cm-stage-module[data-module="actions"]>.cm-module-body:not([hidden])');
  function refreshActions() {
    const body = actionsBodyOf();
    if (decisionPopup()) {draw(); return;}
    if (body) body.innerHTML = actionsBody();
  }
  function closeCardMenu(back = true) {
    if (!cardMenu) return;
    const from = cardMenu.from;
    cardMenu = null; document.getElementById("cm-card-menu")?.remove();
    if (back) C.focusFind(from)?.focus({preventScroll: true});
  }
  actions["board-card-menu-choose"] = el => {closeCardMenu(true); beginChoice(Number(el.dataset.card), el.dataset.act);};
  actions["board-card-menu-do"] = el => {
    const o=currentOffer(el.dataset);if(!o)return;
    closeCardMenu(true);
    if(['undo-mana','undo-land','undo-play'].includes(o.act))return bindOffer(el.dataset);
    /* STANDING RULE (Rob, 2026-10-27): where two clicks already stand between the player and the action -- the card, then its row --
       there is no third step to confirm. A row that asks nothing more is sent; one with a real choice (a mode, a target, a cost, a
       payment) enters the ROB-319 pop-up and is confirmed there. Rob, 2026-10-30, choosing between the two rules: "Two clicks send". */
    /* Only an offer of priority: the picks of a many-of question (discard some, sacrifice some) are toggled here, and sent by its own Confirm. */
    if(view.decision?.kind==="priority")return selfOnly(o) ? commitOffer(o) : beginChoice(o.cardId,o.act);
    option(o.index);
  };
  function commitOffer(o) {
    const d = view?.decision;
    if (!d || sending || !d.options.some((x) => x.index === o.index)) return;
    if(d.kind==='priority' && !selfOnly(o) && !['pass','resolve-all','undo-mana','undo-play','undo-land'].includes(o.act))return beginChoice(o.cardId,o.act);
    /* Sent as it stands, with no pop-up: a swap ends here as it does at a Confirm, and mana tapped or untapped leaves it. */
    if (d.kind === 'priority' && !['activate-mana','undo-mana'].includes(o.act)) endSwap();
    picked = [o.index]; draftRevision = view.revision; actionCard = null; targetReviewing = false;
    return actions["board-confirm"]();
  }
  actions["board-card-menu-view"] = (el) => {const id = el.dataset.card; closeCardMenu(true); inspect(id);};
  actions["board-card-menu-original"] = (el) => {const id = el.dataset.card; closeCardMenu(true); inspect(id, "card", false, true);};
  /* A press anywhere outside it puts it away, and still reaches what it was on. */
  document.addEventListener("pointerdown", (event) => {if (cardMenu && !event.target.closest?.("#cm-card-menu")) closeCardMenu(false);}, true);
  document.addEventListener("keydown", (event) => {
    const m = document.getElementById("cm-card-menu");
    if (!m) {
      const el = event.target.closest?.("#cm-board .cm-bcard[data-card]");
      if (el && view && (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10"))) {event.preventDefault(); openCardMenu(Number(el.dataset.card), el);}
      return;
    }
    if (event.key === "Escape" || event.key === "Tab") {event.preventDefault(); event.stopImmediatePropagation(); closeCardMenu(true); if (actionCard !== null && !picked.length) {actionCard = null; draftRevision = null; refreshActions();} return;}
    const items = [...m.querySelectorAll("[role=menuitem]:not([disabled])")], i = items.indexOf(document.activeElement);
    if (!items.length || !["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    items[event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : (i + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].focus({preventScroll: true});
  }, true);

  /* A GRAVEYARD AS A LIST (ROB-771; Rob, December 28, 2026: "I should be able to double-click the stack and see a pop-up list of what's
     in there. This is the screen where, if a card can be cast from the graveyard, I'd be given the Call-to-Action for that card
     here"). The pile shows its top card alone, so what lies under it -- Squee, the Immortal, castable from there -- was offered
     nowhere on the table. The list is every card of it, newest first; those the room offers a use of now come before the rest, each
     with a button for each way (the room's `use`: "Cast with flashback {2}{R}"), which starts what the hand's own row starts; one that
     could be used but not now says why, in the room's words (`why`). Any seat's: a graveyard is public (CR 404.2). It is drawn
     with the board, so it follows the game while it is open. It is no question and holds nothing up: it is not modal.
     EXILE IS THE SAME LIST (ROB-780; Rob, December 29, 2026: "build the exile list too"). A card in exile lies in its owner's pile and may
     be another player's to play (Hostage Taker), so its button is in that pile, whosever it is. One exiled face down is named only to a
     player who may look at it (the view's `faceDownName`, CR 406.3). */
  const LISTED_PILES = ".cm-board-pile:is([data-zone=graveyard],[data-zone=exile])";
  const pileZone = (word) => word === "exile" ? "Exile" : "Graveyard";
  let pileList = null, pileBack = null;   /* the pile that gets the focus back when a cast begun from its list is canceled, and the card */
  /* A list: three rows with their marks. Never ☰, which is the menu. */
  const LIST = `<svg class="cm-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M2 3.5h2M2 8h2M2 12.5h2M6.5 3.5H14M6.5 8H14M6.5 12.5H14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
  const listedPile = () => pileList && view && pileList.match === view.matchId ? players().find((p) => p.playerId === pileList.seat)?.zones[pileList.zone] || null : null;
  const whosePile = (seat, zone) => `${isYou(seat) ? "Your" : `${nameOf(seat)}'s`} ${ZONE_WORD[zone]}`;
  const pileListButton = (seat, zone, n) => `<button type="button" class="cm-pile-open" data-action="board-pile-list" data-seat="${seat}" data-pile="${ZONE_WORD[zone]}" aria-haspopup="dialog" aria-label="${e(`${whosePile(seat, zone)}: list its ${n === 1 ? "card" : `${n} cards`}`)}">${LIST}</button>`;
  function pileListRow(c) {
    const at = whereIs(c.cardId), zone = at?.zone;
    if (!["Graveyard", "Exile"].includes(zone) || (pileList?.seat === at.p.playerId && pileList.zone === zone && listedPile())) return "";
    const n = Number(at.p.zones[zone].count), said = `List ${isYou(at.p.playerId) ? "your" : `${at.p.name}'s`} ${ZONE_WORD[zone]}, ${n}`;
    return `<button type="button" role="menuitem" class="cm-card-menu-list" data-action="board-pile-list" data-seat="${Number(at.p.playerId)}" data-pile="${ZONE_WORD[zone]}" aria-label="${e(said)}" title="${e(said)}"><i>${LIST}</i><span>${zone} <small>${n}</small></span></button>`;
  }
  /* The ways to use a card now, as buttons: the offers alike in what they are called and cost are one, however many targets or
     payments they come in; those are asked by the pop-up, as from the hand. */
  function pileUses(cardId) {
    if (view.decision?.kind !== "priority") return [];
    const ways = new Map();
    for (const o of optionsFor(cardId)) {
      if (!["cast", "activate", "play-land"].includes(o.act)) continue;
      const key = JSON.stringify([o.act, o.use?.way || "", o.use?.cost || "", o.use?.also || ""]);
      if (!ways.has(key)) ways.set(key, []);
      ways.get(key).push(o);
    }
    return [...ways.values()];
  }
  function pileUseButton(offers, c) {
    const [o] = offers, {way = "", cost = "", also = ""} = o.use || {}, glyph = (MENU[o.act] || ["•"])[0];
    const verb = o.act === "cast" ? (way ? `Cast with ${way.toLowerCase()}` : "Cast") : o.act === "play-land" ? "Play" : way || "Use";
    const costSaid = cost.replace(/\}\{/g, "}, {").replace(/\{[^}]+\}/g, (m) => symbolWords(m));
    const said = `${verb}: ${c.name || c.faceDownName || "a face-down card"}${[costSaid, also].filter(Boolean).map((x) => `, ${x}`).join("")}`;
    return `<button type="button" class="cm-pile-use" data-action="board-pile-use" ${offerAttrs(o)} data-ways="${offers.map((x) => Number(x.index)).join(",")}" aria-label="${e(said)}"${sending ? " disabled" : ""}><i aria-hidden="true">${glyph}</i><span><b>${e(verb)}</b>${cost ? ` ${symbols(cost)}` : ""}${also ? ` <small>${e(also)}</small>` : ""}</span></button>`;
  }
  function pileListHtml() {
    const zone = listedPile();
    if (!zone) {pileList = null; return "";}
    const seat = Number(pileList.seat), all = [...zone.cards].reverse().map((c) => ({c, uses: pileUses(c.cardId)}));
    const row = ({c, uses}) => {
      const name = c.name || (c.faceDownName ? `${c.faceDownName}, face down` : "A face-down card"), why = !uses.length && c.why ? `<p class="cm-pile-why">${askHtml(c.why)}</p>` : "";
      return `<li class="cm-pile-row${uses.length ? " is-usable" : ""}" data-pile-card="${Number(c.cardId)}">
        <button type="button" class="cm-pile-card" data-action="board-pile-read" data-card="${Number(c.cardId)}"${c.name ? ` data-peek-card="${Number(c.cardId)}"` : ""} aria-label="Read ${e(name)}">${c.name ? `<img src="${e(pictureOf(c.name, c))}" alt="" loading="lazy" draggable="false" referrerpolicy="no-referrer">` : `<i class="cm-pile-back" aria-hidden="true"></i>`}<span>${e(name)}</span></button>
        ${uses.length ? `<div class="cm-pile-uses">${uses.map((offers) => pileUseButton(offers, c)).join("")}</div>` : why}</li>`;
    };
    const now = all.filter((x) => x.uses.length), rest = all.filter((x) => !x.uses.length);
    return `<section id="cm-pile-list" class="cm-pile-list" role="dialog" aria-label="${e(`${whosePile(seat, pileList.zone)}, ${zone.count}`)}" data-seat="${seat}" data-pile="${ZONE_WORD[pileList.zone]}">
      <header><h2>${e(whosePile(seat, pileList.zone))} <b>${Number(zone.count)}</b></h2>${ib("✕", "board-pile-close", "Close the list")}</header>
      <ul data-keep-scroll="pile-${ZONE_WORD[pileList.zone]}-${seat}" aria-label="Newest first${now.length ? "; cards you can use now are at the top" : ""}">${[...now, ...rest].map(row).join("") || `<li class="cm-pile-row cm-muted">No cards.</li>`}</ul></section>`;
  }
  /* WHERE IT STANDS: beside its pile, on the side with the room, inside the window and above the action bar and your hand; beside a
     question, when one is asked, never over it. Where there is no room beside a question, the two share the window (shareWithQuestion). */
  const PILE_LEAST = {w: 220, h: 160, ask: 320};   /* the narrowest and the shortest the list is, and the narrowest it makes a question */
  /* The question back where it stands without the list. */
  function freeQuestion() {
    const ask = document.querySelector("#cm-board .cm-required-popup[data-list]");
    if (!ask) return;
    ask.removeAttribute("data-list"); for (const k of ["left", "top", "w", "max"]) ask.style.removeProperty(`--list-ask-${k}`);
  }
  /* A question in the middle of a window with no room beside it: side by side where the window is wide enough for the two, the question made
     no narrower than it must be; on an upright phone the list above and the question under it, each scrolling in itself. So a player can look
     through a pile and answer (Rob, December 29, 2026). A paused question stays where it is, at the foot, and the list ends above it.
     Returns where the list goes: its left edge, and the lines it stands between. */
  function shareWithQuestion(ask, box, pile, top, gap) {
    const set = (how, at) => {ask.dataset.list = how; for (const [k, v] of Object.entries(at)) ask.style.setProperty(`--list-ask-${k}`, `${Math.round(v)}px`);};
    const q = ask.getBoundingClientRect(), beside = innerWidth - 3 * gap - PILE_LEAST.w, middle = (innerWidth - box.offsetWidth) / 2;
    if (ask.classList.contains("is-paused")) return {x: middle, foot: q.top - gap};
    if (beside >= Math.min(q.width, PILE_LEAST.ask)) {
      const w = Math.min(q.width, beside), right = !pile || pile.left + pile.width / 2 > innerWidth / 2;
      box.style.width = `${Math.min(box.offsetWidth, innerWidth - 3 * gap - w)}px`;
      const left = right ? gap : innerWidth - gap - w;
      set("beside", {left, top: q.top, w});
      if (!ask.hasAttribute("data-under")) set("beside", {top: Math.max(gap, (innerHeight - ask.offsetHeight) / 2)});   /* narrower is taller: in the middle again */
      return {x: right ? innerWidth - gap - box.offsetWidth : gap, foot: innerHeight - gap};
    }
    /* The phone's Stack tab stands over a question at the window's foot: this one ends above it. */
    const tab = document.querySelector("#cm-board[data-phone] .cm-stage-handle.cm-stage-right")?.getBoundingClientRect(), end = (tab?.height && tab.top > innerHeight / 2 ? tab.top : innerHeight) - gap;
    /* On a short phone the list starts at the window's top, over the header, sooner than leave the question no room for its answers. */
    const start = end - gap - top >= q.height + PILE_LEAST.h ? top : gap, room = end - gap - start, list = Math.min(box.offsetHeight, Math.max(PILE_LEAST.h, room - q.height)), max = room - list, h = Math.min(q.height, max);
    set("under", {left: q.left, top: end - h, w: q.width, max});
    return {x: middle, head: start, foot: end - h - gap};
  }
  /* The action bar where it comes to rest: it drops in from a little higher up, and measured on the way it left the list over its foot. */
  function atRest(el, read) {
    const moving = (el?.getAnimations?.() || []).filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime)), at = moving.map((a) => a.currentTime);
    moving.forEach((a) => {a.currentTime = a.effect.getComputedTiming().endTime;});
    const out = read();
    moving.forEach((a, i) => {a.currentTime = at[i];});
    return out;
  }
  function placePileList() {
    const box = document.getElementById("cm-pile-list");
    freeQuestion();
    if (!box) return;
    box.style.maxHeight = ""; box.style.width = "";
    const gap = 8, rect = (sel) => {const r = document.querySelector(sel)?.getBoundingClientRect(); return r?.width && r.height ? r : null;};
    const pile = rect(`#cm-board .cm-mat[data-seat="${pileList.seat}"] .cm-board-pile[data-zone=${ZONE_WORD[pileList.zone]}]`), question = rect("#cm-board .cm-required-popup"), bar = atRest(document.querySelector("#cm-board .cm-stage-actions"), () => rect("#cm-board .cm-stage-actions"));
    const top = gap + Math.max(0, ...["#cm-board .cm-stage-top", "#cm-board .cm-phone-rail", "#cm-board .cm-phone-pill"].map((sel) => rect(sel)?.bottom || 0));
    /* Beside a question in a window too narrow for both, it is as narrow as the room there, down to 220. */
    const room = question ? Math.floor(Math.max(question.left, innerWidth - question.right)) - 2 * gap : Infinity;
    if (room >= 220 && room < box.offsetWidth) box.style.width = `${room}px`;
    const w = box.offsetWidth;
    const besides = (r) => r ? [r.left - gap - w, r.right + gap].filter((x) => x >= gap && x + w <= innerWidth - gap) : [];
    const want = pile ? pile.left - gap - w : (innerWidth - w) / 2, near = (xs) => [...xs].sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0];
    const share = question && !besides(question).length ? shareWithQuestion(document.querySelector("#cm-board .cm-required-popup"), box, pile, top, gap) : null;
    const x = share?.x ?? near(besides(question)) ?? near(besides(pile)) ?? Math.max(gap, Math.min(want, innerWidth - gap - w));
    /* The bar at the window's foot is kept in sight where the list would lie over it. */
    const over = bar && bar.left < x + w && bar.right > x, foot = share?.foot ?? (over && bar.top > innerHeight / 2 ? bar.top - gap : innerHeight - gap), head = share?.head ?? (over && bar.bottom < innerHeight / 2 ? Math.max(top, bar.bottom + gap) : top);
    box.style.maxHeight = `${Math.max(160, Math.floor(foot - head))}px`;
    const h = box.offsetHeight, y = Math.max(head, Math.min(pile ? pile.top + pile.height / 2 - h / 2 : head, foot - h));
    box.style.left = `${Math.round(x)}px`; box.style.top = `${Math.round(y)}px`;
  }
  function openPileList(seat, zone) {
    if (!view) return;
    pileList = {seat, zone, match: view.matchId, held: false};
    if (inspection) inspection = null;
    peek(null); draw();
    const box = document.getElementById("cm-pile-list");
    if (!box) return;
    (box.querySelector(".cm-pile-use:not([disabled])") || box.querySelector("[data-action=board-pile-close]")).focus({preventScroll: true});
    say(box.getAttribute("aria-label"));
  }
  /* The pile's own control; on a small mat, which has none, its top card. */
  const pileButton = ({seat, zone}) => [`.cm-pile-open[data-seat="${seat}"][data-pile="${ZONE_WORD[zone]}"]`, `.cm-mat[data-seat="${seat}"] .cm-board-pile[data-zone=${ZONE_WORD[zone]}] .cm-bcard[data-card]`]
    .map((sel) => document.querySelector(`#cm-board ${sel}`)).find((el) => el?.getClientRects().length);
  function closePileList(back = true) {
    if (!pileList) return;
    const from = pileList;
    pileList = null; peek(null); document.getElementById("cm-pile-list")?.remove(); freeQuestion();
    if (back) pileButton(from)?.focus({preventScroll: true});
  }
  /* A use taken by the game while its button had the focus: the focus stays in the list. */
  function holdPileList() {
    const box = document.getElementById("cm-pile-list");
    if (box && pileList.held && (!document.activeElement || document.activeElement === document.body)) box.querySelector("[data-action=board-pile-close]")?.focus({preventScroll: true});
    if (pileList) pileList.held = false;
    /* And a cast begun from the list and gone back from (the room asks its payment, so Cancel is a round trip): back to the pile. */
    if (pileBack && whereIs(pileBack.cardId)?.zone !== pileBack.zone) pileBack = null;
    if (!pileBack || !view?.decision || view.decision.kind !== "priority" || choiceFlow || sending || offeredPending?.revision === view.revision) return;
    if (!document.activeElement || document.activeElement === document.body) pileButton(pileBack)?.focus({preventScroll: true});
    pileBack = null;
  }
  actions["board-pile-list"] = (el, event) => {if (event?.detail >= 2) return;   /* the second press of a double click on the control: it is open already */
    const seat = Number(el.dataset.seat), zone = pileZone(el.dataset.pile), open = pileList?.seat === seat && pileList.zone === zone; closeCardMenu(false); if (open) closePileList(); else openPileList(seat, zone);};
  actions["board-pile-close"] = () => closePileList();
  actions["board-pile-read"] = (el) => inspect(el.dataset.card);
  actions["board-pile-use"] = (el) => {
    const o = currentOffer(el.dataset), only = new Set(String(el.dataset.ways || "").split(",").map(Number));
    if (!o || !pileList) return;
    const {seat, zone} = pileList;
    closePileList();pileBack = {seat, zone, cardId: o.cardId};
    /* As a row of the hand card's menu: one that asks nothing more is sent, any other opens the pop-up (board-card-menu-do). */
    if (only.size === 1 && selfOnly(o)) commitOffer(o); else beginChoice(o.cardId, o.act, null, pileButton(pileBack), null, only);
  };
  /* A press outside puts it away and still reaches what it was on -- but a question's own pop-up, the card being read and its own pile
     are not outside it. The focus goes back to the pile, unless what was pressed has taken it. */
  const ownPile = (el) => !!el && el.dataset.seat === String(pileList.seat) && pileZone(el.dataset.pile) === pileList.zone;
  document.addEventListener("pointerdown", (event) => {
    if (!pileList || event.target.closest?.("#cm-pile-list, #cm-card-menu, #cm-card-inspector, .cm-required-popup, .cm-board-peek") || ownPile(event.target.closest?.(".cm-pile-open"))) return;
    const from = pileList;
    closePileList(false);
    setTimeout(() => {if (!pileList && (!document.activeElement || document.activeElement === document.body)) pileButton(from)?.focus({preventScroll: true});}, 0);
  }, true);
  /* Escape closes it before anything under it: the question it stands beside is not canceled by it. A card being read closes first. */
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !document.getElementById("cm-pile-list") || cardMenu || inspection || document.querySelector("#cm-dialog[open]")) return;
    event.preventDefault(); event.stopImmediatePropagation(); closePileList();
  }, true);

  /* THE WHEEL OVER YOUR HAND SIZES ITS CARDS (Rob, 2026-10-25: "When cursor is over cards in players hand and they
     scroll, the hand card's size should increase or decrease."). Over your own hand -- 3D's fan, the tray in
     Focus, the phone's hand -- the wheel up grows its cards and down shrinks them, continuously, through Hand cards: the
     one value its sliders show (the tray's, Camera's ✋), which follow at once; kept on this device once the wheel has
     stopped a moment. It is heard first, in the capture, and 3D's zoom and a row's scroll leave a wheel it has taken.
     Sideways -- Shift with the wheel, or a trackpad's sideways swipe -- still scrolls a hand too wide for its place (3D's
     fan, which shows seven at a time, turns to the next ones); ⌘/Ctrl with the wheel keeps its meaning. */
  const OWN_HAND = ".cm-stage-fan:not(.is-backs), .cm-board-hand:not(.is-backs) .cm-board-hand-cards, .cm-board[data-phone] .cm-hand-show:not(.is-held) .cm-hand-fan";
  let fanTurn = 0;
  document.addEventListener("wheel", (event) => {
    if (!view || event.ctrlKey || event.metaKey) return;
    const own = event.target.closest?.(OWN_HAND);
    if (!own || !own.closest("#cm-board")) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
    if (event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
      if (!own.matches(".cm-stage-fan")) return;   /* the browser scrolls a tray or a phone's hand that overflows */
      const n = players()[view.seat]?.zones.Hand.count || 0;
      if (n <= 7) return;
      event.preventDefault();
      fanTurn += (event.deltaX || event.deltaY) * unit;
      if (Math.abs(fanTurn) >= 50) {const by = Math.sign(fanTurn); fanTurn = 0; cycleHand(view.seat, by);}
      return;
    }
    if (!event.deltaY) return;
    event.preventDefault();
    const [lo, hi] = C.cardScaleRange(), from = handLive ?? scaleOf("hand");
    const next = Math.max(lo, Math.min(hi, from * Math.exp(-event.deltaY * unit * .001)));
    if (next === from) return;
    setScale("hand", next, {live: true});
    handKeep = setTimeout(() => {if (handLive === null) return; keep(SCALE_KEY.hand, inRange(handLive)); handLive = null;}, 300);
  }, {capture: true, passive: false});

  /* YOUR SIDE OF THE TABLE, LENGTHENED (Rob, 2026-10-25: "Player can expand the table (and their mat size automatically
     in proportion) by ctrl-left-click, hold and pull or push (move cursor up or down), to increase / decrease the length
     of the table on their side. They can do this all the way down, underneath the hand's cards, to the padding at the
     screen edge."). In 3D, Ctrl (or ⌘) and the left button pressed anywhere on the table -- the bare table, a mat, or a
     card on it: with Ctrl held it is the table that is taken, never the card, so the press plays, picks and drags
     nothing -- then dragged down lengthens your side toward you, up shortens it, by as much table as the pointer crosses.
     Your mat grows with it, its zones and cards in proportion; the seats across the table keep their size and the camera
     stays. From the length it always had to the screen's foot (CrankStage.geometry); kept on this device when let go;
     Ctrl/⌘ + double-click on the table, or ↕ in Camera at 100%, puts it back. While Ctrl/⌘ is held the pointer over the
     table is ↕. The hand's fan, Camera, the question and the card's menu keep their own. */
  const setStretch = (state) => {const host = document.getElementById("cm-board"); if (!host || (host.dataset.stretch || null) === state) return; if (state) host.dataset.stretch = state; else delete host.dataset.stretch;};
  const ctrlHeld = (event) => {if (!stretch) setStretch((event.ctrlKey || event.metaKey) && view && stageEnabled() ? "ready" : null);};
  for (const type of ["keydown", "keyup"]) addEventListener(type, (event) => {if (/^(Control|Meta)$/.test(event.key)) ctrlHeld(event);}, true);
  addEventListener("pointermove", ctrlHeld, true);   /* Ctrl pressed or let go while the window was elsewhere */
  addEventListener("blur", () => {if (!stretch) setStretch(null);});
  const stretchable = (event) => event.button === 0 && (event.ctrlKey || event.metaKey) && event.pointerType !== "touch" && view && stageEnabled() && globalThis.CrankStage
    && event.target.closest?.("#cm-board .cm-stage-region") && !event.target.closest(OVERLAYS);
  document.addEventListener("pointerdown", (event) => {
    if (!stretchable(event)) return;
    const from = CrankStage.pick(event.clientX, event.clientY), g = stageGeom;
    if (!from || !g) return;
    event.preventDefault(); event.stopImmediatePropagation();
    const host = document.getElementById("cm-board"), start = {x: event.clientX, y: event.clientY, reach: g.reach / reachUnit(g)};
    const s = stretch = {id: event.pointerId, moved: false};
    const move = (next) => {
      if (next.pointerId !== s.id) return;
      if (!s.moved) {if (Math.hypot(next.clientX - start.x, next.clientY - start.y) < 4) return; s.moved = true; setStretch("on"); peek(null);}
      const at = CrankStage.pick(next.clientX, next.clientY), most = stageGeom.reachMost / reachUnit(stageGeom);
      camera.reach = Math.max(0, Math.min(most, at ? start.reach + (at.y - from.y) / reachUnit(g) : next.clientY > start.y ? most : camera.reach));
      fitStage(host);
    };
    const end = (next) => {
      if (next.pointerId !== s.id) return;
      removeEventListener("pointermove", move, true); removeEventListener("pointerup", end, true); removeEventListener("pointercancel", end, true);
      stretch = null; setStretch(null); ctrlHeld(next);
      /* The press was the table's, not what it was on: its click goes nowhere. */
      const swallow = (c) => {c.preventDefault(); c.stopImmediatePropagation();};
      addEventListener("click", swallow, {capture: true, once: true}); setTimeout(() => removeEventListener("click", swallow, {capture: true}), 250);
      if (!s.moved) return;
      reachSet = true; keep(REACH_KEY, camera.reach.toFixed(4));
      fitStage(host);   /* and the table is built again at its new length */
    };
    addEventListener("pointermove", move, true); addEventListener("pointerup", end, true); addEventListener("pointercancel", end, true);
  }, true);
  /* nor a card's drag, nor the browser's menu (a Mac's Ctrl + click) */
  document.addEventListener("dragstart", (event) => {if (stretch) event.preventDefault();}, true);
  document.addEventListener("contextmenu", (event) => {if (stretch) {event.preventDefault(); event.stopImmediatePropagation();}}, true);
  document.addEventListener("dblclick", (event) => {
    if (!stretchable(event)) return;
    event.preventDefault(); event.stopImmediatePropagation();
    camera.reach = 0; reachSet = true; keep(REACH_KEY, "0"); fit();
  }, true);
  /* CARD SIZE BY ALT + DRAG (Rob, 2026-10-27: "Alt+left-click+drag up/down to zoom card size in/out on the area that's clicked ... drag up on
     the battlefield, the card size increases. I do the same down on Lands and the same occurs."). Held over a mat, anywhere on it -- the
     battlefield, the lands, a card -- Alt + the left button dragged up grows the cards, down shrinks them, as Camera's Cards slider does in
     3D and Board cards does in Focus (the one size each view keeps; 3D draws it larger or smaller on every mat). Kept as the
     sliders keep it; the press is the size's, so nothing is played, picked or dragged by it. */
  let sizing = null;
  document.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.pointerType === "touch" || !view) return;
    if (!event.target.closest?.("#cm-board .cm-mat") || event.target.closest(OVERLAYS)) return;
    event.preventDefault(); event.stopImmediatePropagation();
    const flat = !hud(), host = document.getElementById("cm-board"), from = flat ? scaleOf("board") : camera.cards, y0 = event.clientY;
    const s = sizing = {id: event.pointerId, moved: false};
    const move = (next) => {
      if (next.pointerId !== s.id) return;
      if (!s.moved) {if (Math.abs(next.clientY - y0) < 3) return; s.moved = true; host.dataset.cardsize = "on"; peek(null);}
      const to = from * Math.exp((y0 - next.clientY) / 250);
      if (flat) {setScale("board", to); return;}
      camera.cards = Math.round(Math.max(70, Math.min(CAMERA_MAX, to)));
      const slider = host.querySelector('[data-stage-camera="cards"]');
      if (slider) {slider.value = camera.cards; slider.parentElement.querySelector("output").textContent = `${camera.cards}%`;}
      fit();
    };
    const end = (next) => {
      if (next.pointerId !== s.id) return;
      removeEventListener("pointermove", move, true); removeEventListener("pointerup", end, true); removeEventListener("pointercancel", end, true);
      sizing = null; delete host.dataset.cardsize;
      const swallow = (c) => {c.preventDefault(); c.stopImmediatePropagation();};
      addEventListener("click", swallow, {capture: true, once: true}); setTimeout(() => removeEventListener("click", swallow, {capture: true}), 250);
      if (!s.moved) return;
      if (!flat) keep("cm-stage-card-size-v2", String(camera.cards));
    };
    addEventListener("pointermove", move, true); addEventListener("pointerup", end, true); addEventListener("pointercancel", end, true);
  }, true);
  document.addEventListener("dragstart", (event) => {if (sizing) event.preventDefault();}, true);
  /* ↕ in Camera: the same length, from the keyboard too; built again when it is let go. */
  document.addEventListener("input", (event) => {
    const el = event.target.closest?.("#cm-board [data-stage-length]"); if (!el) return;
    camera.reach = Math.max(0, (Number(el.value) - 100) / 100); stretch = stretch || {slider: true}; fitStage(document.getElementById("cm-board"));
  });
  document.addEventListener("change", (event) => {
    const el = event.target.closest?.("#cm-board [data-stage-length]"); if (!el) return;
    if (stretch?.slider) stretch = null;
    reachSet = true; keep(REACH_KEY, camera.reach.toFixed(4)); fitStage(document.getElementById("cm-board"));
  });
  /* Playable area in Camera: the land follows the slider as it moves, and is kept when it is let go. */
  document.addEventListener("input", (event) => {
    const el = event.target.closest?.("#cm-board [data-stage-area]"); if (!el) return;
    const [lo, , hi] = areaRange(); camera.area = Math.max(lo, Math.min(hi, Number(el.value) || 100));
    el.setAttribute("aria-valuetext", `${Math.round(camera.area)}%`); el.parentElement.querySelector("output").textContent = `${Math.round(camera.area)}%`;
    fitStage(document.getElementById("cm-board"));
  });
  document.addEventListener("change", (event) => {
    const el = event.target.closest?.("#cm-board [data-stage-area]"); if (!el) return;
    keep(AREA_KEY, String(Math.round(camera.area))); fitStage(document.getElementById("cm-board"));
  });
  /* The opponents' boards and cards in Camera (ROB-777), as Playable area: they follow the slider, and are kept when it is let go. */
  document.addEventListener("input", (event) => {
    const el = event.target.closest?.("#cm-board [data-stage-others]"); if (!el) return;
    camera[el.dataset.stageOthers] = Number(el.value) || 100; fit();   /* the whole fit: rows that scroll, and a hologram on its card, go by the size */
  });
  document.addEventListener("change", (event) => {
    const el = event.target.closest?.("#cm-board [data-stage-others]"); if (!el) return;
    keep(OTHERS_KEYS[el.dataset.stageOthers], String(Math.round(camera[el.dataset.stageOthers]))); fit();
  });
  actions["board-pane"] = () => {paneShut = !paneShut; draw();};
  /* The button a menu was opened from, for Escape to give the focus back to. */
  let popupFrom = null;
  const opened = (el, open) => {popupFrom = open ? C.focusKey(el) : null;};
  actions["board-also"] = (el) => {alsoOpen = !alsoOpen; stepsOpen = false; historyOpen = false; opened(el, alsoOpen); draw();};
  actions["board-steps"] = (el) => {stepsOpen = !stepsOpen; historyOpen = false; opened(el, stepsOpen); draw();};
  actions["board-panel"] = () => {panelOpen = !panelOpen; if (panelOpen && coach.open) {coach.open = false; drawCoach();} draw();};
  actions["board-panel-tab"] = (el) => {if (PANEL_TABS.some(([k]) => k === el.dataset.view)) {panelTab = el.dataset.view; draw();}};
  let lastPhone = null;
  addEventListener("resize", () => {
    if (!document.getElementById("cm-board") || !view) return;
    const now = phone() ? (innerHeight > innerWidth ? "portrait" : "landscape") : "no";
    if (now !== lastPhone) {lastPhone = now; draw(); if (coach.open) drawCoach();} else fit();
  });
  actions["board-vitals"] = (el) => {if (!view) return; if (el?.closest?.("#cm-table-menu")) {tableMenuOpen = false; draw(); document.querySelector("#cm-board [data-action=board-table-menu]")?.focus({preventScroll: true});} tableVitals();};
  actions["board-view"] = (el) => {setMode(el.dataset.view); document.querySelector("#cm-board [data-action=board-camera]")?.focus({preventScroll: true});};
  /* 3D is a game view, independent of browser full-screen. */
  function setMode(next) {
    if (!VIEWS.some(([k]) => k === next)) return;
    maxCameraHold(matMax && next === "focus");   /* Max stays through a change of view; the zoom and place it holds are Focus's alone */
    mode = next; cameraOpen = false; confirmEnd = false; stepsOpen = false; historyOpen = false;
    /* Full screen opens on your own board (its point is your playable space); ⟳ walks round from there. */
    if (view) focus = mode === "full" ? view.seat : (focus ?? view.seat);
    try {localStorage.setItem(VIEW_KEY, mode);} catch {}
    peek(null);
    draw();
    if (coach.open) drawCoach();
  }
  function leaveFullscreen() {if (document.fullscreenElement) document.exitFullscreen().catch(() => {});}

  /* Show hand and Card zoom. */
  actions["board-show-hand"] = () => {showing = showing ? null : "fan"; held = null; peek(null); draw();};
  actions["board-hand-close"] = () => {showing = null; held = null; draw();};
  actions["board-hand-hold"] = (el) => {held = Number(el.dataset.card); showing = "held"; draw();};
  actions["board-hand-back"] = () => {held = null; showing = "fan"; draw();};
  actions["board-hand-do"] = (el) => {const index = Number(el.dataset.index); showing = null; held = null; option(index);};
  actions["board-zoom-do"] = (el) => {
    if (el.dataset.match !== view?.matchId || el.dataset.choice !== view?.decision?.id || Number(el.dataset.revision) !== view?.revision) {
      C.notice("The game changed. Review the current choices in Actions."); openModuleDrawer("actions"); draw(); return;
    }
    option(Number(el.dataset.index));
  };
  actions["board-control-inspect"] = (el) => {
    const c = battlefieldCards().find(c => c.cardId === Number(el.dataset.controlCard));
    if (!c || !foreignControl(c)) return;
    controlPeek(null);
    controlInspection = {cardId: c.cardId, matchId: view.matchId};
    C.modal("Control details", `<div id="cm-control-details">${controlDetails(c)}</div><div class="cm-form-footer">${b("Close", "close")}</div>`);
  };
  document.addEventListener("pointerover", event => {
    const el = event.target.closest?.(".cm-control-ghost");
    // Redrawing under a stationary mouse must not replace the keyboard-focused ghost's explanation.
    if (document.activeElement?.matches(".cm-control-ghost") && document.activeElement !== el) return;
    if (el && event.pointerType === "mouse") controlPeek(el);
  });
  document.addEventListener("pointerout", event => {
    const el = event.target.closest?.(".cm-control-ghost");
    if (el && !el.contains(event.relatedTarget)) controlPeek(document.activeElement?.matches(".cm-control-ghost") ? document.activeElement : null);
  });
  document.addEventListener("focusin", event => {const el = event.target.closest?.(".cm-control-ghost"); if (el) controlPeek(el);});
  document.addEventListener("focusout", event => {if (event.target.closest?.(".cm-control-ghost")) controlPeek(null);});
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !document.getElementById("cm-control-peek")) return;
    // Dismiss the topmost explanation first. Closing a drawer in the same keypress redraws
    // the ghost under the stationary pointer and immediately opens its tooltip again.
    controlPeek(null); event.preventDefault(); event.stopImmediatePropagation();
  });
  document.addEventListener("pointerdown", () => controlPeek(null), {capture: true});
  document.addEventListener("dblclick", (event) => {if (showing === "held" && event.target.closest && event.target.closest(".cm-hand-held")) actions["board-hand-back"]();});
  document.addEventListener("pointermove", (event) => {pointerAt = {x: event.clientX, y: event.clientY};}, {passive: true, capture: true});
  /* A HOLOGRAM SHOWS ITS CARD (ROB-752; Rob, 2026-12-28: "when I hover my cursor over one of the [holos] that are coming to attack, for example, I'd
     like to see the card pop up"). The standees take no pointer, so every press still goes to what is under them; the pointer's place is asked of
     them instead (CrankHolo.at), and only over bare table: a card, a button or a menu under the pointer keeps its own hover. */
  const HOLO_UNDER = ".cm-bcard, button, a, input, select, summary, [data-peek-card], [data-peek-name], .cm-stage-actions, .cm-stage-caption, .cm-stage-hand";
  let holoOver = null;
  function holoHover(target, pressed = false, still = false) {
    if (holoOver === null && (pressed || !globalThis.CrankHolo)) return;
    const own = target?.closest?.(HOLO_UNDER), free = !pressed && !showing && !own && target?.closest?.("#cm-board .cm-stage-region");
    const on = free ? CrankHolo.at(pointerAt.x, pointerAt.y) : null, id = on && findCard(on.id)?.name ? on.id : null;
    if (id === holoOver) return;
    holoOver = id;
    const asks = target?.closest?.(".cm-bcard, [data-peek-card], [data-peek-name]") || pictureAt(target);
    if (!asks || pressed || still) peek(null);   /* else what is under the pointer has already asked for its own */
    if (id !== null) peek(on.el);
  }
  /* The fight moved or ended under a still pointer: nothing says it was left. */
  function holoStill() {if (holoOver !== null && pointerAt) holoHover(document.elementFromPoint(pointerAt.x, pointerAt.y), false, true);}
  document.addEventListener("pointermove", (event) => {if (event.pointerType === "mouse") holoHover(event.target, event.buttons !== 0);}, {passive: true});
  document.addEventListener("pointerdown", () => {if (peekId !== null) peek(null);}, {capture: true});
  /* A press on the monarch's crown (ROB-289) says what the monarch does, as a callout, where a touch has no hover; the seat
     button it sits in is not pressed with it. */
  document.addEventListener("click", (event) => {
    const crown = event.target.closest?.("#cm-board .cm-monarch");
    if (!crown) return;
    event.preventDefault(); event.stopImmediatePropagation();
    callouts([{tone: "value", glyph: "crown", word: "MONARCH", line: MONARCH_LINE}]);
  }, {capture: true});
  /* A tap on an entry shows its card, a second tap or a tap elsewhere puts it away; the keyboard's focus does the same. */
  document.addEventListener("click", (event) => {
    const entry = event.target.closest && event.target.closest(".cm-board-stack .cm-stack-entry");
    if (entry) stackPeek(stackShown === entry.dataset.stackName && document.getElementById("cm-stack-peek") ? null : entry);
    else if (stackShown !== null) stackPeek(null);
  });
  document.addEventListener("focusin", (event) => {const entry = event.target.closest && event.target.closest(".cm-board-stack .cm-stack-entry"); if (entry) stackPeek(entry);});
  document.addEventListener("focusout", (event) => {if (event.target.closest && event.target.closest(".cm-board-stack .cm-stack-entry")) stackPeek(null);});
  document.addEventListener("pointerover", (event) => {
    /* A card named in text (a History line, a spell's target) shows that card, and not the entry or line it is in. */
    const named = event.target.closest?.(NAMED);
    if (named && event.pointerType === "mouse" && document.getElementById("cm-board") && view) {
      pointerAt = {x: event.clientX, y: event.clientY};
      if (stackShown !== null) stackPeek(null);
      if (!showing) namePeek(named);
      return;
    }
    const entry = event.target.closest && event.target.closest(".cm-board-stack .cm-stack-entry");
    if (entry && event.pointerType === "mouse") stackPeek(entry);
    else if (stackShown !== null && event.pointerType === "mouse" && !(event.target.closest && event.target.closest("#cm-stack-peek"))) stackPeek(null);
    pointerAt = {x: event.clientX, y: event.clientY};
    if (event.pointerType !== "mouse" || !document.getElementById("cm-board") || !view) return;
    /* A card, or an option that names one (data-peek-card: "Interplanar Beacon" in a cost's question), pops it up. */
    const el = event.target.closest && event.target.closest(".cm-board .cm-bcard[data-card], #cm-board [data-peek-card]");
    if (!el) {
      const pic = pictureAt(event.target);
      if (pic && !pic.closest(PICTURE_SKIP) && !showing) peekPicture(pic);
      return;
    }
    if (el.closest(".cm-board-peek, .cm-full-pick, .cm-panel-card, #cm-card-inspector")) return;
    if (el.dataset.peekCard !== undefined) {if (!showing && peekId !== Number(el.dataset.peekCard)) peek(el); return;}
    const id = Number(el.dataset.card); if (id !== hover) {hover = id; drawPick();}
    if (!showing) peek(el);
  });
  document.addEventListener("focusin", event => {
    const spoken = event.target.closest?.(NAMED);
    if (spoken && !showing) {namePeek(spoken); return;}
    const el = event.target.closest?.("#cm-board .cm-bcard[data-card], #cm-board [data-peek-card]");
    /* A choice pop-up's card name shows its picture to the pointer only: the pop-up opens with the focus on it, and a press
       on it opens the card itself (Rob, 2026-12-23). */
    if (el && !showing && !el.closest("#cm-card-inspector, .cm-board-peek") && !el.matches(".cm-flow-name")) peek(el);
  });
  document.addEventListener("focusout", event => {
    if (event.target.closest?.(NAMED)) {namePeek(null); return;}
    if (event.target.closest?.("#cm-board .cm-bcard[data-card], #cm-board [data-peek-card]")) peek(null);
  });
  /* The Lands group's open or shut, kept for its question as the board redraws (toggle does not bubble: caught going down). */
  document.addEventListener("toggle", (event) => {const el = event.target; if (el.isConnected && el.matches?.(".cm-board-lands-group")) landsOpen = el.open ? el.dataset.landsFor : null;}, true);
  document.addEventListener("pointerout", (event) => {
    const spoken = event.target.closest?.(NAMED);
    if (spoken && !spoken.contains(event.relatedTarget)) {namePeek(null); return;}
    const named = event.target.closest?.("#cm-board [data-peek-card]");
    if (named && !named.contains(event.relatedTarget)) {peek(null); return;}
    const el = event.target.closest && event.target.closest(".cm-board .cm-bcard[data-card]");
    if (!el) {
      const pic = pictureAt(event.target);
      if (pic && !(event.target.closest?.(".cm-stack-pile") || pic).contains(event.relatedTarget)) peekPicture(null);
      return;
    }
    if (hover !== null) {hover = null; drawPick();}
    peek(null);
  });
  /* A RIGHT CLICK ON A CARD SHOWS WHAT IT CAN DO (Rob, 2026-10-25), in every view: the card's menu (cardMenuHtml). The
     browser's own menu never opens on the 3D table, where a held right button looks (the head look) and the card's menu
     opens when a quick press is let go. The Menu key and Shift+F10 open it on the card with the focus; a touch's long
     press still reads the card (below). */
  document.addEventListener("contextmenu", (event) => {
    if (!view || !document.getElementById("cm-board")) return;
    if(event.target.closest?.('#cm-card-menu')){event.preventDefault();return;}
    if (hold) {event.preventDefault(); return;}   /* a right press on the 3D table, answered when it is let go */
    /* ...and the menu event that comes with letting it go: Windows sends it on the release, after letGo has answered it (a look ended, or
       the card's menu opened), however long the press was held. */
    if (performance.now() - letGoAt < 300) {event.preventDefault(); return;}
    const el = event.target.closest?.(".cm-board .cm-bcard[data-card]"), stage = hud() && event.target.closest?.("#cm-board .cm-stage-region");
    const table = stage && !event.target.closest(OVERLAYS);
    if (!el && !stage) return;
    event.preventDefault();
    const recent = lastPress && performance.now() - lastPress.at < 900 ? lastPress : null, right = recent?.button === 2;
    if (!el || (recent && recent.type !== "mouse")) return;
    if (table && stageEnabled() && (hold || right)) return;   /* the 3D table answers a right press when it is let go; Focus opens a card's menu at once */
    peek(null); openCardMenu(Number(el.dataset.card), right ? {x: event.clientX, y: event.clientY} : el, el);
  });
  /* THE LOBBY'S MUSIC (Rob, 2026-10-09: "Lobby music."): the pack's lobby bed ("Lobby / seat", bgm_lobby_mythic_calm), from
     the first press on a table's page before its game -- a browser plays nothing before one -- and crossfading into the
     game's bed when the board opens (listen). The board keeps the one player, so one bed plays at a time; leaving the
     table's page stops it (detach), and the board's mute keeps it quiet. */
  const LOBBY_BED = "bgm_lobby_mythic_calm";
  document.addEventListener("pointerdown", (event) => {
    if (attached || !event.isTrusted || !C.main || !C.main.contains(event.target) || !document.querySelector(".cm-cloud-table")) return;
    const a = sound();
    if (!a) return;
    if (a.isArmed()) {a.startBgm(LOBBY_BED); return;}
    a.arm().then((on) => {if (on && !attached && document.querySelector(".cm-cloud-table")) a.startBgm(LOBBY_BED);});
  }, true);
  /* THE GESTURE (docs/plan-play-audio.md): the audio context is made and resumed inside the first press on the board,
     with nothing awaited before it, or the browser refuses to play and says nothing. The bed starts with it. */
  document.addEventListener("pointerdown", (event) => {
    if (!view || !attached || !event.isTrusted || !event.target.closest || !event.target.closest("#cm-board")) return;
    const a = sound();
    if (!a || a.isArmed()) return;
    a.arm().then((on) => {if (on && view) {const bed = CrankAudio.bedFor(view, view.seat); if (bed) a.startBgm(bed);}});
  }, true);
  let press = null, inspectedPress = 0;
  document.addEventListener("click", event => {
    // A touch long-press may be followed by a synthetic click after the inspector redraw.
    // Consume that release; it is inspection, never a cast on the card now underneath it.
    if (inspectedPress && performance.now() - inspectedPress < 900 && event.detail > 0) {
      inspectedPress = 0; event.preventDefault(); event.stopImmediatePropagation();
    }
  }, true);
  document.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse") return;
    const el = event.target.closest && event.target.closest(".cm-board .cm-bcard[data-card]");
    if (!el || !view) return;
    const at = [event.clientX, event.clientY];
    /* A held finger lifts the card first (HAND_HOLD); one that then stays put is reading it, and is given longer to start moving. */
    const read = () => {
      if (handDrag?.lifted && press && !press.waited) {press.waited = true; press.timer = setTimeout(read, 400); return;}
      press = null; if (handDrag) {handDragEnd(); handClickGuard = false;}
      inspectedPress = performance.now(); inspect(el.dataset.card);
    };
    press = {at, timer: setTimeout(read, 500)};
  });
  const unpress = (event) => {if (press && (event.type !== "pointermove" || Math.hypot(event.clientX - press.at[0], event.clientY - press.at[1]) > 10)) {clearTimeout(press.timer); press = null;}};
  for (const type of ["pointerup", "pointercancel", "pointermove"]) document.addEventListener(type, unpress);

  /* THE BOARD'S KEYS, only while it is on the page and no dialog is open: Space (show hand, when nothing that
     Space would press has the focus), 1–9 (hold that card), Enter (do the held card's first thing), Escape
     (back a step: held, fanned, a menu, the panel, full screen), ⌘/Ctrl + and − (card size). */
  document.addEventListener("keydown", (event) => {
    if(C.accountMenuOpen?.() || document.querySelector('#cm-user-menu:popover-open'))return;
    const popup=document.querySelector('.cm-required-popup:not(.is-paused)');
    if(popup && !inspection && !coach.open && !cameraOpen && !historyOpen && !tableMenuOpen && !document.querySelector('#cm-card-menu,#cm-dialog[open]')){
      if(event.key==='Escape'){event.preventDefault();actions[allAsk?'board-flow-all-cancel':'board-flow-cancel']();return;}
      if(event.key==='Tab'){
        const controls=[...popup.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex="0"]')].filter(el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&(el.matches('summary')||!el.closest('details:not([open])'));});
        const at=controls.indexOf(document.activeElement),next=event.shiftKey?at-1:at+1;
        if(at<0 || next<0 || next>=controls.length){event.preventDefault();controls[event.shiftKey?controls.length-1:0]?.focus();}
      }
      return;
    }
    if(document.getElementById('cm-card-menu'))return;
    if(C.accountMenuOpen?.() || document.querySelector('#cm-user-menu:popover-open'))return;
    if (event.key === "Escape" && coach.open && event.target.closest?.("#cm-board-coach")) {event.preventDefault(); actions["board-coach"](); return;}
    /* Escape closes what is showing. While a card is being inspected no hover preview is drawn, but the card last hovered is
       still remembered: that memory must not take the Escape meant for the inspection (ROB-236; it took two presses). */
    if (event.key === "Escape" && peekId !== null && !showing) {peek(null); if (!inspection) return;}
    if (event.key === "Escape" && stackShown !== null) stackPeek(null);
    const sizing = (event.ctrlKey || event.metaKey) && ["+", "=", "-", "_"].includes(event.key);
    if (!document.getElementById("cm-board") || !view || document.querySelector("#cm-dialog[open]")) return;
    const tag = (document.activeElement && document.activeElement.tagName) || "";
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(tag);
    if (event.key === "Escape" && showing) {
      if (showing === "held") actions["board-hand-back"](); else actions["board-hand-close"]();
      return;
    }
    /* A menu closed by Escape gives the focus back to the button that opened it, if the focus was on the board. */
    if (event.key === "Escape" && (historyOpen || stepsOpen || alsoOpen || tableMenuOpen)) {
      const a = document.activeElement, back = !a || a === document.body || a.closest("#cm-board") ? popupFrom : null;
      tableMenuOpen = false; historyOpen = false; stepsOpen = false; alsoOpen = false; confirmEnd = false; popupFrom = null; draw();
      const el = C.focusFind(back);
      if (el && el.isConnected) el.focus({preventScroll: true});
      return;
    }
    if (event.key === "Escape" && cameraOpen) {cameraOpen=false; draw(); document.querySelector("[data-action=board-camera]")?.focus(); return;}
    if (event.key === "Escape" && inspection) {event.preventDefault(); actions["board-inspect-close"](); return;}
    if (event.key === "Escape" && picked.length && !blocking()) {event.preventDefault();actions["board-reset"]();return;}
    if (coach.open && event.target && event.target.matches && event.target.matches(".cm-coach-input") && event.key === "Enter" && !event.shiftKey) {
      event.preventDefault(); event.target.form.requestSubmit(); return;
    }
    if (event.key === "Escape" && coach.open) {actions["board-coach"](); return;}
    if (sizing) {
      event.preventDefault();
      const n = C.setCardScale(C.cardScale() + (event.key === "-" || event.key === "_" ? -10 : 10));
      document.dispatchEvent(new CustomEvent("cm-card-scale", {detail: {scale: n, live: false}}));
      fit();
      return;
    }
    if (typing) return;
    if (event.key === " " && (!document.activeElement || document.activeElement === document.body || (showing && document.activeElement.closest(".cm-hand-show")))) {
      event.preventDefault(); actions["board-show-hand"](); return;
    }
    if (showing && /^[1-9]$/.test(event.key)) {
      const c = myHand()[Number(event.key) - 1];
      if (c) {held = c.cardId; showing = "held"; draw();}
      return;
    }
    if (showing === "held" && event.key === "Enter") {
      /* a button of the pop-up with the focus (one of the held card's ways, Back to hand) is pressed, as Help says */
      const a = document.activeElement;
      if (a && a.matches("button") && a.closest(".cm-hand-show") && !a.closest(".cm-hand-held")) return;
      const first = optionsFor(held)[0];
      if (first) {event.preventDefault(); showing = null; held = null; option(first.index);}
      return;
    }
    if (event.key === "Escape") {
      if (showing === "held") {actions["board-hand-back"](); return;}
      if (showing) {actions["board-hand-close"](); return;}
      if (focus !== view.seat) {focus = view.seat; draw(); return;}
      tableMenuOpen = true; draw(); document.querySelector('[data-action=board-table-menu]')?.focus(); return;
    }
  });
  /* ⚙ opens the one Settings window, on Gameplay. A phone's header has no room for it: there Settings is in the account menu. */
  actions["board-settings"] = () => {
    cameraOpen = false; tableMenuOpen = false; historyOpen = false; stepsOpen = false; alsoOpen = false; confirmEnd = false; draw();
    document.querySelector("#cm-board [data-action=board-settings]")?.focus({preventScroll: true});
    C.openSettings({tab: "gameplay"});
  };
  actions["board-coach"] = el => {
    const fromMenu=!!el?.closest?.('#cm-table-menu');if(fromMenu)tableMenuOpen=false;
    coach.open=!coach.open;historyOpen=false;
    const request=coachFocusRequest=coach.open?{key:coachKey(),matchId:view?.matchId,armed:false,from:null}:null;
    if(coach.open){if(!moduleSide("coach"))inspection=null;panelOpen=false;openModuleDrawer("coach");if(phone()){stageSide=true;chatOpen=false;stageRail=false;}}
    draw();drawCoach();if(fromMenu)document.querySelector('#cm-board [data-action=board-table-menu]')?.focus({preventScroll:true});
    if(request){request.from=C.focusKey(document.activeElement);request.armed=true;focusRequestedCoach(document.getElementById('cm-board-coach'));}
  };
  document.addEventListener('pointerdown',event=>{if(coachFocusRequest?.armed&&!event.target.closest?.('#cm-board-coach'))coachFocusRequest=null;},true);
  document.addEventListener('keydown',event=>{if(coachFocusRequest?.armed&&!['Shift','Control','Alt','Meta'].includes(event.key))coachFocusRequest=null;},true);
  actions["board-recommend"] = () => {coach.open=true;if (!moduleSide("coach")) inspection = null;openModuleDrawer("coach");if(phone()){stageSide=true;chatOpen=false;stageRail=false;}draw();drawCoach();ask_("What are my best actions right now?");};
  actions["board-coach-ask"] = (el) => ask_(el.dataset.q);
  /* Show me: the cards an answer names, lit on the board for four seconds. Why?: each play's reason, one sentence. */
  actions["board-coach-show"] = (el) => {
    const m = coach.thread[Number(el.dataset.i)];
    if (!m || !m.show) return;
    coachShown = new Set(m.show); clearTimeout(coachShownTimer);
    coachShownTimer = setTimeout(() => {coachShown = new Set(); draw();}, 4000);
    draw();
  };
  actions["board-coach-why"] = (el) => {const m = coach.thread[Number(el.dataset.i)]; if (m) {m.open = !m.open; drawCoach();}};
  /* Clear chat is ⋯'s command, so doing it closes ⋯ (the redraw keeps the menu as it finds it). */
  actions["board-coach-clear"] = (el) => {
    const more=el?.closest?.('.cm-coach-more'),returnFocus=more?.contains(document.activeElement);
    coach.thread=[];coach.typing=false;coach.asked+=1;if(more)more.open=false;drawCoach();
    if(returnFocus)document.querySelector('#cm-board-coach .cm-coach-more>summary')?.focus({preventScroll:true});
  };
  document.addEventListener("submit", (event) => {
    if (!event.target.matches || !event.target.matches("[data-coach-form]")) return;
    event.preventDefault();
    const input = event.target.querySelector(".cm-coach-input"), q = input?.value;
    if(!canAsk(q))return;
    input.value = ""; ask_(q);
  });
  /* HISTORY ▾ CLOSES ON A PRESS ANYWHERE OUTSIDE IT, as the app's popover menus do (item 16). The menu is taken out
     where it is rather than by a redraw, so the press that closed it still reaches whatever it was on. */
  document.addEventListener("pointerdown", (event) => {
    if (!document.getElementById("cm-board")) return;
    if (document.querySelector("#cm-dialog[open]")) return;
    const t = event.target;
    if (!historyOpen) return;
    if (t && t.closest && (t.closest("#cm-board-history") || t.closest("[data-action=board-history]"))) return;
    historyOpen = false;
    document.getElementById("cm-board-history")?.remove();
  });
  actions["board-history"] = (el) => {const from=el?.closest?.('#cm-table-menu')?document.querySelector('[data-action=board-table-menu]'):el;historyOpen = !historyOpen; tableMenuOpen=false;stepsOpen = false; opened(from, historyOpen); draw(); if (historyOpen) document.querySelector("#cm-board-history .cm-history-filter")?.focus();};
  actions["board-end"] = async (el) => {
    if (el.dataset.confirm !== "1") {confirmEnd = true; draw(); document.querySelector("#cm-table-menu [data-action=board-end-cancel]")?.focus(); return;}
    confirmEnd = false; tableMenuOpen = false;
    await tableApi().api("POST", `${tableApi().tableUrl(tableId)}/end`);
    draw();   /* the room's own view, ended, follows on the socket */
  };
  actions["board-record"] = async () => {
    const {record} = await tableApi().api("GET", `${tableApi().tableUrl(tableId)}/record?match=${encodeURIComponent(view.matchId)}`);
    C.download(`CrankMagic-${record.matchId}-${record.kind === "full" ? "full-record" : "your-record"}.json`, JSON.stringify(record, null, 2));
    /* A download changes nothing in the library, so it offers no Undo (the result filed a moment ago is not this). */
    C.notice(record.kind === "full" ? "The full record is downloaded: its seed and decision tape play the game again." : `Your record is downloaded: your seat's view and the game's history.`, false, {undo: false});
  };
  actions["board-end-cancel"] = () => {confirmEnd = false; draw(); document.querySelector("#cm-table-menu [data-action=board-end]")?.focus();};
  actions["board-concede"] = async (el) => {
    if (el?.dataset.confirm !== '1') {C.modal('Concede this game?', `<p>Your seat concedes this game.</p><div class="cm-actions">${b('Cancel','close')}${b('Concede','board-concede',{confirm:'1'},true)}</div>`); return;}
    actions.close(); tableMenuOpen = false; await tableApi().api('POST', `${tableApi().tableUrl(tableId)}/concede`); draw();
  };
  actions["board-rematch"] = (el) => answerRematch(el.dataset.accept === "yes");
  actions["board-leave"] = async () => {const id = tableId; C.board.close(); await tableApi().refresh(id);};
  /* The filter hides and shows the rows where they are, so typing keeps its place. */
  document.addEventListener("input", (event) => {
    if (!event.target || !event.target.matches || !event.target.matches("[data-board-history-filter]")) return;
    historyFilter = event.target.value;
    const rows = event.target.parentElement.querySelectorAll(".cm-history-list li");
    const all = lines();
    rows.forEach((row, i) => {if (all[i]) row.hidden = !matches(all[i]);});
    /* The note that this is the game's start is no line to match; the way to older lines stays (it filters what is loaded: "Load earlier"). */
    event.target.parentElement.querySelectorAll(".cm-history-list li.cm-history-more.cm-muted").forEach((row) => {row.hidden = historyFilter !== "";});
  });
  document.addEventListener("input", (event) => {
    const same = event.target && event.target.dataset && event.target.dataset.boardSame;
    if (same === undefined || !view || !view.decision) return;
    setSame(String(same).split(",").map(Number), Number(event.target.value));
  });
  document.addEventListener("input", (event) => {
    const i = event.target && event.target.dataset && event.target.dataset.boardAmount;
    if (i === undefined || !view || !view.decision) return;
    amounts[Number(i)] = Math.max(0, Math.floor(Number(event.target.value) || 0));
    const foot = document.querySelector("#cm-board-decision .cm-board-decision-foot");
    if (!foot) return;
    const total = amounts.reduce((n, v) => n + (Number(v) || 0), 0);
    foot.querySelector(".cm-muted").textContent = `${total} of ${view.decision.total}`;
    const confirm = foot.querySelector("[data-action=board-confirm]");
    if (confirm) confirm.disabled = total !== view.decision.total || sending;
  });
  /* The card-size slider moves the cards under the pointer: the rows are fitted again as it does. Tools (and ⌘/Ctrl
     + / −) is the table's size, and sets the board's and the hand's to its value (item 6). */
  document.addEventListener("cm-card-scale", (event) => {
    if (!view || !document.getElementById("cm-board")) return;
    const n = event.detail && event.detail.scale;
    handLive = null; clearTimeout(handKeep);
    if (n) {keep(SCALE_KEY.board, inRange(n)); keep(SCALE_KEY.hand, inRange(n));}
    /* Tools' card size is the flat table's too: Camera's Cards takes its value, so the boards follow it (3D keeps its own). */
    if (n && !stageEnabled()) {
      camera.cards = Math.round(Math.max(70, Math.min(CAMERA_MAX, n))); keep("cm-stage-card-size-v2", String(camera.cards));
      const slider = document.querySelector('#cm-board [data-stage-camera="cards"]');
      if (slider) {slider.value = camera.cards; const out = slider.parentElement.querySelector("output"); if (out) out.textContent = `${camera.cards}%`;}
    }
    applyScales();
    for (const scope of ["board", "hand"]) for (const el of document.querySelectorAll(`#cm-board [data-board-scale="${scope}"]`)) {
      el.value = String(scaleOf(scope));
      const out = el.parentElement.querySelector("output");
      if (out) out.textContent = `${scaleOf(scope)}%`;
    }
    fit();
  });
  document.addEventListener("input", (event) => {
    const el = event.target.closest && event.target.closest("#cm-board [data-board-scale]");
    if (el) setScale(el.dataset.boardScale, el.value);
  });
  /* THE BARS, dragged: the one between the rows moves the share; the one atop the tray grows the hand's cards by the
     height dragged (the boards shrinking alike to leave it room). Followed on the document, so a view that arrives
     mid-drag and redraws the board does not drop it. */
  document.addEventListener("pointerdown", (event) => {
    const el = event.target.closest && event.target.closest("#cm-board [data-drag]");
    if (!el || !view || event.button > 0) return;
    event.preventDefault();
    const kind = el.dataset.drag;
    if(kind==='zones') {const grid=el.closest('.cm-mat-grid');drag={kind,seat:Number(el.dataset.zoneSeat),grid,y:zonePoint(grid,event.clientX,event.clientY),from:parseFloat(grid.style.getPropertyValue('--field-px')),total:Number(grid.dataset.zoneTotal)};}
    /* The pointer's place is read in the mat's own pixels, as the lands divider's is: a mat is laid out at one size and drawn at another. */
    else if (kind === "matside") {const grid = el.closest(".cm-mat-grid"); drag = {kind, grid, x: matPoint(grid, event.clientX, event.clientY)?.x ?? null, from: Number(grid.dataset.sideW) || 0};}
    else if (kind === "pane") drag = {kind, x: event.clientX, from: paneWidth()};
    else if (kind === "panelw") drag = {kind, x: event.clientX, from: panelWidth()};
    /* A module's height from the height it shows now; the card's size by the height dragged (a card is 7 tall for 5 wide). */
    else if (kind === "modh") {const body = el.closest(".cm-stage-module")?.querySelector(":scope>.cm-module-body"); drag = {kind, y: event.clientY, id: el.dataset.moduleId, from: body ? body.getBoundingClientRect().height : moduleH(el.dataset.moduleId) || 200};}
    else if (kind === "deskcard") {const c = el.parentElement?.previousElementSibling; drag = {kind, y: event.clientY, from: c?.matches(".cm-action-card") ? Math.min(deskW(), c.getBoundingClientRect().height * 5 / 7) : deskW()};}
    else if (kind === "panel" || kind === "side") {
      const col = el.closest(kind === "panel" ? ".cm-board-panel" : ".cm-full-side");
      drag = {kind, y: event.clientY, from: splitOf(kind), per: Math.max(1, col ? col.getBoundingClientRect().height : 600)};
    } else {
      const c = document.querySelector("#cm-board .cm-board-hand .cm-board-hand-cards .cm-bcard"), s = scaleOf("hand");
      drag = {kind, y: event.clientY, from: s, per: Math.max(40, c ? c.getBoundingClientRect().height / (s / 100) : 104)};
    }
    document.documentElement.classList.add("cm-dragging");
  });
  document.addEventListener("pointermove", (event) => {
    if (!drag) return;
    if(drag.kind==='zones'){const at=zonePoint(drag.grid,event.clientX,event.clientY);if(at!==null&&drag.y!==null)setZones(drag.seat,drag.from+at-drag.y,drag.total,{save:false});return;}
    if (drag.kind === "matside") {const at = matPoint(drag.grid, event.clientX, event.clientY)?.x ?? null; if (at !== null && drag.x !== null) setMatSide(drag.from - (at - drag.x), {save: false}); return;}   /* dragged left, the side widens */
    if (drag.kind === "pane") {setPane(drag.from + event.clientX - drag.x); return;}
    if (drag.kind === "panelw") {setPanelW(drag.from - (event.clientX - drag.x)); return;}
    const dy = event.clientY - drag.y;
    if (drag.kind === "modh") {setModuleH(drag.id, drag.from + dy); return;}
    if (drag.kind === "deskcard") {setDeskW(drag.from + dy * 5 / 7); return;}
    if (drag.kind === "panel" || drag.kind === "side") setSplit(drag.kind, drag.from + dy / drag.per);
    else setScale("hand", drag.from - dy / drag.per * 100);
  });
  const endDrag = () => {if (drag) {if(drag.kind==='zones'){const grid=drag.grid;keep(zoneKey(drag.seat),parseFloat(grid.style.getPropertyValue('--field-px'))/drag.total);}if(drag.kind==='matside'&&matSide)keep(MAT_SIDE_KEY,String(matSide));drag = null; document.documentElement.classList.remove("cm-dragging");}};
  document.addEventListener('dblclick',event=>{const el=event.target.closest?.('#cm-board [data-drag="zones"]');if(!el)return;keep(zoneKey(Number(el.dataset.zoneSeat)),.6);fitBoardZones(document.getElementById('cm-board'));});
  document.addEventListener('dblclick',event=>{if(event.target.closest?.('#cm-board [data-drag="matside"]'))setMatSide(null);});
  /* A double click on a module's bar gives it back its own height. */
  document.addEventListener("dblclick", (event) => {const el = event.target.closest && event.target.closest('#cm-board [data-drag="modh"]'); if (el) clearModuleH(el.dataset.moduleId);});
  document.addEventListener("pointerup", endDrag);
  document.addEventListener("pointercancel", endDrag);
  document.addEventListener("keydown", (event) => {
    const el = event.target.closest && event.target.closest("#cm-board [data-drag]");
    if (!el) return;
    if(el.dataset.drag==='zones'){if(!['ArrowUp','ArrowDown','Home'].includes(event.key))return;event.preventDefault();const grid=el.closest('.cm-mat-grid'),seat=Number(el.dataset.zoneSeat),total=Number(grid.dataset.zoneTotal);setZones(seat,event.key==='Home'?total*.6:parseFloat(grid.style.getPropertyValue('--field-px'))+(event.key==='ArrowDown'?16:-16),total);return;}
    /* The side's left edge: ← widens the side (the edge moves left), → narrows it, Home gives back the two cards' width. */
    if (el.dataset.drag === "matside") {
      if (!["ArrowLeft", "ArrowRight", "Home"].includes(event.key)) return;
      event.preventDefault(); setMatSide(event.key === "Home" ? null : (Number(el.closest(".cm-mat-grid").dataset.sideW) || 0) + (event.key === "ArrowLeft" ? 16 : -16)); return;
    }
    if (el.dataset.drag === "pane") {
      if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
      event.preventDefault(); setPane(paneWidth() + (event.key === "ArrowRight" ? 20 : -20)); return;
    }
    /* The right pane's edge: ← widens it (the edge moves left), → narrows it. */
    if (el.dataset.drag === "panelw") {
      if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
      event.preventDefault(); setPanelW(panelWidth() + (event.key === "ArrowLeft" ? 20 : -20)); return;
    }
    if (!["ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const up = event.key === "ArrowUp" ? 1 : -1;
    /* A bar under a module or the card: ↓ makes it taller, as dragging down does. */
    if (el.dataset.drag === "modh") {const body = el.closest(".cm-stage-module")?.querySelector(":scope>.cm-module-body"); setModuleH(el.dataset.moduleId, (moduleH(el.dataset.moduleId) || body?.getBoundingClientRect().height || 200) - up * 20); return;}
    if (el.dataset.drag === "deskcard") {setDeskW(deskW() - up * 14); return;}
    if (el.dataset.drag === "panel" || el.dataset.drag === "side") setSplit(el.dataset.drag, splitOf(el.dataset.drag) - up * 0.02);
    else setScale("hand", scaleOf("hand") + up * 5);
  });
  /* A PICTURE THAT DOES NOT COME IS ASKED FOR AGAIN (ROB-660, ROB-670): crankmagic-pictures.js asks for it a second, then two, five,
     ten, twenty, then every thirty seconds, about three minutes in all, at each address it has in turn, hidden while it waits so
     the card's own frame names it; only then does the card keep its frame. ROB-660 gave up after four seconds, and Rob's opening
     hand, never drawn again, kept four frames. A choice pop-up's picture asks three times before its tile (ROB-341). */
  function askAgain(img, options) {return PICTURES ? PICTURES.askAgain(img, options) : false;}
  /* A picture that does not come leaves the card's own frame, which already names it. */
  // A loaded picture replaces the fallback name. Do not leave hidden text painted under a rotated image.
  document.addEventListener("load", event => {const img=event.target;if(img?.matches?.('.cm-bcard[data-card] img') && img.naturalWidth>0)img.dataset.cardLoaded='true';}, true);
  document.addEventListener("error", (event) => {
    const t = event.target;
    /* The choice pop-up's art (ROB-341): no card frame behind it, so a picture that does not come is a card-shaped tile with the
       card's name, as a card on the board is, never the browser's broken-image icon. */
    if (t && t.matches && t.matches("img.cm-flow-card, img.cm-flow-thumb") && t.dataset.fallbackName) {
      if (askAgain(t, {patient: false})) return;
      /* The name is drawn by the style sheet (`data-name`), not added as text: an option's own words stay what they were. A
         thumbnail's button already says its card, so the tile is hidden from a screen reader; the source art is an image. */
      const tile = document.createElement("span");
      tile.className = `${t.className} is-artless`;
      tile.dataset.name = t.dataset.fallbackName;
      if (t.matches(".cm-flow-thumb")) tile.setAttribute("aria-hidden", "true");
      else { tile.setAttribute("role", "img"); tile.setAttribute("aria-label", t.dataset.fallbackName); }
      t.replaceWith(tile);
      return;
    }
    if (!(t && t.matches && t.matches(".cm-bcard img, .cm-combat-card img, .cm-block-tile img"))) return;
    /* A token look with no picture of its own (a made-up creature type) is the card's own art, not nothing (ROB-329). */
    const fallback = t.dataset ? t.dataset.lookFallback : "";
    if (fallback) {delete t.dataset.lookFallback; t.src = fallback; return;}
    if (askAgain(t)) return;
    t.remove();
  }, true);
});
