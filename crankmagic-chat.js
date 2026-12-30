/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE TABLE'S CHAT (docs/ui-lane/lounge-contract.md §5; Rob, 2026-12-29: "we need to get the chat function working in the lobby and
 * in the game"). One conversation per table, from its lobby through its games: this file holds what was said, what you are
 * writing, who is typing and what you have not read, and draws the one panel the lobby and the board both show.
 *
 * THE PANEL IS NEVER DRAWN AGAIN. The lobby is redrawn when the table changes and the board at every view, so the panel stands
 * beside them in the page (as the Coach does), and only its own parts are written: a half-written line, its caret, a phone's
 * keyboard and the typing dots are never cut off by a game moving on.
 *
 * WORDS ARE TEXT. Everything another person wrote or is called goes in as textContent, or through C.esc in the drawer's module.
 *
 * NO KEY PRESSED IN THE CHAT REACHES THE GAME: the board's shortcuts listen on the document, and with a question open they take
 * Tab and Escape too (Escape would cancel the question). See the listener on the window below.
 */
(() => {
"use strict";
(globalThis.CrankFeatures ||= []).push((C) => {
  const e = C.esc;
  const MAX = 300, LEFT_FROM = 50, KEEP = 200, GROUP_MS = 3 * 60 * 1000;
  /* Typing is said again while it goes on, taken back after a pause, and forgotten by the others if nothing more is heard. */
  const SAY_EVERY = 2500, PAUSE = 4000, FORGET = 6000;
  const RETRY_MAX = 15000, WIDE = 1360, READ_KEY = "cm-chat-read", OPEN_KEY = "cm-lobby-chat";
  const kept = (key) => {try {return localStorage.getItem(key);} catch {return null;}};
  const keep = (key, value) => {try {localStorage.setItem(key, value);} catch {/* this visit only */}};

  let tableId = null, mine = null, may = false, log = [], draft = "", error = "", read = 0;
  let where = null, open = false, atEnd = true, newBelow = false, link = null;
  let outbox = [], posting = null, lines = 0;   /* your lines not yet the table's: {key, text, state: "sending" | "failed"} */
  const typing = new Map();   /* who (a seat, or a watcher's name) -> {name, until} */
  const listeners = new Set();
  const told = () => {for (const fn of listeners) fn();};

  const isMine = (m) => m.seatId !== null && m.seatId === mine;
  const last = () => log.length ? log[log.length - 1].id : 0;
  const unread = () => log.filter((m) => m.id > read && !isMine(m)).length;
  function markRead() {
    if (document.visibilityState === "hidden" || read >= last() || panel?.dataset.slim) return;   /* slim, the panel shows no messages */
    read = last(); newBelow = false;
    keep(READ_KEY, JSON.stringify({table: tableId, read}));
    paint(); told();
  }

  /* In front of the reader, at its newest line, a message is read as it comes. */
  const seen = () => {if (open && atEnd && !panel?.hidden && panel?.style.visibility !== "hidden") markRead();};

  /* Said to a screen reader by the one polite region of the page the chat is on: the lobby's, or the board's own. */
  function aloud(words) {
    if (where === "board") {C.chat.sayOnBoard?.(words); return;}
    const said = document.getElementById("cm-chat-said"); if (said) said.textContent = words;
  }

  /* ---- what was said ---- */
  function add(messages) {
    const fresh = messages.filter((m) => m && typeof m.text === "string" && !log.some((x) => x.id === m.id));
    if (!fresh.length) return [];
    log = [...log, ...fresh].sort((a, b) => a.id - b.id).slice(-KEEP);
    for (const m of fresh) {
      typing.delete(m.seatId ?? m.name);   /* it is said: no longer being typed */
      const mineNow = isMine(m) ? outbox.find((l) => l.state === "sending" && l.text === m.text) : null;
      if (mineNow) {outbox = outbox.filter((l) => l !== mineNow); posting = null; queueMicrotask(post);}   /* yours came round before its answer */
    }
    return fresh;
  }
  /** The table as it was just read: its chat, your seat, and whether you may write here. */
  function table(t) {
    if (tableId !== t.tableId) {
      reset(); tableId = t.tableId;
      try {const was = JSON.parse(kept(READ_KEY)); if (was?.table === tableId) read = Number(was.read) || 0;} catch {/* nothing kept */}
    }
    const seat = t.yourSeat ?? t.seats?.findIndex((s) => s?.you);
    mine = Number.isInteger(seat) && seat >= 0 ? seat : null;
    may = !(t.spectating === true && t.youAreAdmin !== true);
    const first = !log.length, fresh = add(t.chat || []);
    if (fresh.length && !first) arrived(fresh);
    paint(); seen(); told();
  }
  function reset() {
    tableId = null; mine = null; may = false; log = []; draft = ""; outbox = []; posting = null; error = ""; read = 0; typing.clear(); atEnd = true; newBelow = false; stopTyping(false);
    const box = input(); if (box) box.value = "";
  }
  /** A frame of the chat, from the board's socket or the lobby's. */
  function heard(frame) {
    if (frame.type === "typing") {
      const who = frame.seatId ?? frame.name;
      if (frame.seatId !== null && frame.seatId === mine) return;
      if (frame.on === true && typeof frame.name === "string") {typing.set(who, {name: frame.name, until: performance.now() + FORGET}); setTimeout(forget, FORGET + 50);}
      else typing.delete(who);
      paintTyping(); told();
      return;
    }
    const fresh = add([frame.message]);
    if (fresh.length) {arrived(fresh); paint(); seen(); told();}
  }
  function forget() {
    const now = performance.now(), before = typing.size;
    for (const [who, t] of typing) if (t.until <= now) typing.delete(who);
    if (typing.size !== before) {paintTyping(); told();}
  }
  function arrived(fresh) {
    const others = fresh.filter((m) => !isMine(m));
    if (!others.length) return;
    if (!atEnd) newBelow = true;
    /* The board says it in its own polite region; the lobby has this one. Never a second voice. */
    if (where === "lobby") aloud(others.map((m) => `${m.name || "A player"} says: ${m.text}`).join(" "));
  }

  /* ---- who is typing ---- */
  /** "Sam is typing", "Sam and Lee are typing", "Several people are typing", or "". */
  function typingWords() {
    const names = [...typing.values()].map((t) => t.name);
    return !names.length ? "" : names.length === 1 ? `${names[0]} is typing` : names.length === 2 ? `${names[0]} and ${names[1]} are typing` : "Several people are typing";
  }
  const DOTS = `<span class="cm-chat-dots" aria-hidden="true"><i></i><i></i><i></i></span>`;
  let saidAt = -Infinity, pause = null;
  const sayTyping = (on) => {try {link?.({type: "typing", on});} catch {/* the line is down: nobody needs to know */}};
  function nowTyping() {
    clearTimeout(pause);
    if (!draft.trim()) {stopTyping(); return;}
    pause = setTimeout(stopTyping, PAUSE);
    if (performance.now() - saidAt < SAY_EVERY) return;
    saidAt = performance.now(); sayTyping(true);
  }
  function stopTyping(say = true) {
    clearTimeout(pause);
    if (saidAt === -Infinity) return;
    saidAt = -Infinity; if (say) sayTyping(false);
  }

  /* ---- a line sent ---- */
  function write(value) {
    draft = value;
    const box = input();
    for (const el of document.querySelectorAll(".cm-chat-input")) if (el !== document.activeElement && el.value !== value) el.value = value;
    if (box && box.value !== value) box.value = value;
    paintFoot();
  }
  /* A line leaves the box at once, so the next one can be written while it goes. It stands at the list's end, "Sending..." when that takes a while,
     until the table has it; lines go one after another, in the order written. A refused one comes back to the box, or, with another line begun
     there, stays in the list to be sent again. */
  function send() {
    const text = draft.trim();
    if (!text || !may || !tableId) return;
    outbox.push({key: ++lines, text, state: "sending"});
    error = ""; stopTyping(false); atEnd = true; write(""); paint(); told(); post();
  }
  async function post() {
    const line = posting ? null : outbox.find((l) => l.state === "sending");
    if (!line) return;
    const id = tableId, run = posting = {};
    try {
      const T = C.tableApi, answer = await T.api("POST", `${T.tableUrl(id)}/chat`, {text: line.text});
      if (tableId === id) {if (answer?.message) add([answer.message]); outbox = outbox.filter((l) => l !== line);}   /* in this order: the same words waiting behind it are another line */
    } catch (problem) {
      if (tableId === id && outbox.includes(line)) {   /* gone from the list: the table told everyone of it, and only the answer was lost */
        error = `Not sent. ${problem.message || "Try again."}`; line.state = "failed";
        const {text} = line;
        if (!draft) write(text);
        if (draft === text) outbox = outbox.filter((l) => l !== line);
        aloud(error);
      }
    }
    if (posting === run) posting = null;
    if (tableId !== id) return;
    paint(); if (!error) markRead(); told(); post();
  }

  /* ---- drawing ---- */
  const clock = (at) => {const d = new Date(at); return Number.isFinite(d.getTime()) ? d.toLocaleTimeString("en-US", {hour: "numeric", minute: "2-digit"}) : "";};
  /* Lines one person says one after another stand under one name. */
  const starts = (m, i) => {const p = log[i - 1]; return !p || p.seatId !== m.seatId || p.name !== m.name || m.at - p.at > GROUP_MS;};
  const lineClass = (m, i) => `cm-chat-line${isMine(m) ? " is-mine" : ""}${starts(m, i) ? " is-first" : ""}`;
  const placeholder = () => may ? "Message everyone" : "Only the players chat";
  const outClass = (n) => `cm-chat-line is-mine is-${outbox[n].state}${n || (log.length && isMine(log[log.length - 1])) ? "" : " is-first"}`;
  const outState = (l) => l.state === "sending" ? `<em class="cm-chat-state">Sending…</em>` : `<em class="cm-chat-state">Not sent</em> <button type="button" class="cm-chat-again" data-chat-act="again" data-line="${l.key}">Send again</button>`;
  /** The chat as the drawer's module draws it, inside the board and drawn again with it. */
  function module() {
    const words = typingWords();
    return `<section class="cm-chat" data-chat aria-label="Game chat"><ol class="cm-chat-list" aria-label="Messages">${log.length || outbox.length
      ? log.map((m, i) => `<li class="${lineClass(m, i)}">${starts(m, i) ? `<b>${e(m.name || "A player")}</b> <time>${e(clock(m.at))}</time> ` : ""}<span>${e(m.text)}</span></li>`).join("") + outbox.map((l, n) => `<li class="${outClass(n)}"><span>${e(l.text)}</span> ${outState(l)}</li>`).join("")
      : `<li class="cm-chat-empty cm-muted">No messages yet.</li>`}</ol>
      <p class="cm-chat-typing" style="--dots-at:-${Math.round(performance.now() % 1200)}ms">${words ? `<span>${e(words)}</span>${DOTS}` : ""}</p>
      ${error ? `<p class="cm-chat-error">${e(error)}</p>` : ""}
      <form class="cm-chat-form" data-chat-form><input class="cm-chat-input" type="text" maxlength="${MAX}" autocomplete="off" enterkeyhint="send" aria-label="Message to everyone" placeholder="${placeholder()}" value="${e(draft)}"${may ? "" : " disabled"}><button type="submit" class="v-button compact"${may ? "" : " disabled"}>Send</button></form></section>`;
  }

  let panel = null, tab = null, drawn = "";
  const part = (name) => panel?.querySelector(`[data-part=${name}]`);
  const input = () => part("input");
  function build() {
    if (panel) return;
    panel = document.createElement("aside");
    panel.className = "cm-chat-panel cm-chat"; panel.id = "cm-chat-panel"; panel.dataset.chat = ""; panel.setAttribute("aria-label", "Chat"); panel.hidden = true;
    panel.innerHTML = `<header><h2>Chat</h2><button type="button" class="cm-chat-close" data-chat-act="close" aria-label="Close chat" title="Close chat">✕</button></header>
      <div class="cm-chat-scroll"><ol class="cm-chat-list" data-part="list" aria-label="Messages" tabindex="0"></ol><button type="button" class="cm-chat-newer" data-part="newer" data-chat-act="newer" hidden>↓ New messages</button></div>
      <p class="cm-chat-typing" data-part="typing"></p><p class="cm-chat-error" data-part="error" hidden></p>
      <form class="cm-chat-form" data-chat-form><input class="cm-chat-input" data-part="input" type="text" maxlength="${MAX}" autocomplete="off" enterkeyhint="send" aria-label="Message to everyone" aria-describedby="cm-chat-left"><button type="submit" class="v-button primary compact" data-part="send">Send</button></form>
      <p class="cm-chat-left" id="cm-chat-left" data-part="left" hidden></p>`;
    tab = document.createElement("button");
    tab.type = "button"; tab.className = "cm-chat-tab"; tab.dataset.chatAct = "open"; tab.setAttribute("aria-controls", "cm-chat-panel"); tab.setAttribute("aria-expanded", "false");
    part("list").addEventListener("scroll", () => {
      if (panel.hidden) return;
      const list = part("list"); atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
      if (atEnd) {newBelow = false; markRead();}
      part("newer").hidden = !newBelow;
    });
  }
  function paintTyping() {
    const line = part("typing"), words = typingWords();
    if (!line || line.dataset.words === words) return;   /* the same words: the dots go on, not started again */
    line.dataset.words = words; line.replaceChildren();
    if (words) {const span = document.createElement("span"); span.textContent = words; line.append(span); line.insertAdjacentHTML("beforeend", DOTS);}
  }
  function paintFoot() {
    if (!panel) return;
    const box = input(), left = MAX - draft.length;
    box.disabled = !may; box.placeholder = placeholder();
    /* Never shut under the press that sent the line: a button that shuts drops the focus to the page, and the next key is the game's. */
    part("send").disabled = !may; part("send").setAttribute("aria-disabled", String(!draft.trim()));
    part("left").hidden = left > LEFT_FROM; part("left").textContent = left > LEFT_FROM ? "" : `${left} left`;
    if (part("error").textContent !== error) part("error").textContent = error;
    part("error").hidden = !error;
  }
  function paint() {
    if (!panel) return;
    const list = part("list"), key = JSON.stringify([mine, log.map((m) => m.id), outbox.map((l) => [l.key, l.state])]);
    if (key !== drawn) {
      drawn = key;
      list.replaceChildren(...(log.length || outbox.length ? log.map((m, i) => {
        const li = document.createElement("li"); li.className = lineClass(m, i);
        const text = document.createElement("span"); text.textContent = m.text;
        if (starts(m, i)) {const b = document.createElement("b"), at = document.createElement("time"); b.textContent = m.name || "A player"; at.textContent = clock(m.at); li.append(b, " ", at, " ");}
        li.append(text); return li;
      }).concat(outbox.map((l, n) => {
        const li = document.createElement("li"), text = document.createElement("span"); li.className = outClass(n); text.textContent = l.text;
        li.append(text, " "); li.insertAdjacentHTML("beforeend", outState(l)); return li;
      })) : [Object.assign(document.createElement("li"), {className: "cm-chat-empty cm-muted", textContent: "No messages yet. Say hello."})]));
    }
    paintTyping(); paintFoot();
    if (!panel.hidden && atEnd) list.scrollTop = list.scrollHeight;
    part("newer").hidden = !newBelow;
    const n = unread(), label = `${open ? "Close" : "Open"} chat${n ? `, ${n} new message${n === 1 ? "" : "s"}` : ""}`;
    if (tab.getAttribute("aria-label") !== label) {
      tab.setAttribute("aria-label", label); tab.replaceChildren("Chat");
      if (n) {const i = document.createElement("i"); i.className = "cm-chat-count"; i.setAttribute("aria-hidden", "true"); i.textContent = n > 99 ? "99+" : String(n); tab.append(i);}
    }
    tab.setAttribute("aria-expanded", String(open));
  }
  /** Shown or put away. `focus`: a person asked for it, so the caret goes in the box (not on a touch screen, where that throws up the keyboard). */
  function show(on, {focus = false} = {}) {
    build(); open = on; panel.hidden = !on;
    if (where === "lobby") {tab.hidden = on; C.main.dataset.chatBeside = on ? "open" : "shut";}
    paint();
    if (on) {const list = part("list"); atEnd = true; list.scrollTop = list.scrollHeight; markRead();
      if (focus) (may && !matchMedia("(pointer:coarse)").matches ? input() : part("list")).focus({preventScroll: true});}
    told();
  }
  /* In full screen the lobby is the whole screen: the chat waits behind its tab, unless a line is being written, and stands beside the lobby again
     in a window. Opened there, it stays until it is shut. */
  const screenFull = matchMedia("(display-mode: fullscreen)");
  let putAway = false;
  screenFull.addEventListener?.("change", () => {
    if (where !== "lobby") return;
    if (screenFull.matches) {putAway = open && !writing(); if (putAway) show(false);}
    else if (putAway) {putAway = false; if (!open) show(true);}
  });
  /** The panel put in the page beside the lobby or the board; what was half written and the focus stay with it. */
  function mount(place) {
    build();
    const box = input(), moved = where !== place;
    caretNow(); const back = caret; caret = null;
    where = place; panel.dataset.where = place;
    if (place === "lobby") {
      if (panel.parentElement !== C.main) {C.main.append(tab, panel); C.main.insertAdjacentHTML("beforeend", `<p class="cm-sr-only" id="cm-chat-said" role="status" aria-live="polite"></p>`);}
      panel.style.cssText = ""; delete panel.dataset.slim;
      if (moved) show(innerWidth >= WIDE && kept(OPEN_KEY) !== "shut" && !screenFull.matches);
    } else {
      tab.remove(); document.getElementById("cm-chat-said")?.remove(); delete C.main.dataset.chatBeside;
      if (panel.parentElement !== C.main) C.main.append(panel);
    }
    if (back && document.activeElement !== box) {if (moved && place === "board") {panel.hidden = false; open = true;} if (!panel.hidden) {box.focus({preventScroll: true}); box.setSelectionRange(...back);}}
    return moved;
  }
  /** Whether someone is in the middle of a line: the lobby's panel then stays open as the game takes the page. */
  const writing = () => {caretNow(); return open && (draft.trim() !== "" || document.activeElement === input());};
  /* Where the caret is, asked before the page under the panel is replaced (which takes the focus away). */
  let caret = null;
  function caretNow() {const box = input(); if (box && document.activeElement === box) caret = [box.selectionStart, box.selectionEnd];}

  /* ---- the lobby's own line to the table (?lobby=1): what is said and who is typing, at once rather than at the next read ---- */
  let socket = null, retry = 0, retryTimer = null;
  function lobby(id) {
    if (socket && socket.table === id) return;
    leaveLobby();
    const url = new URL(`/api/tables/${encodeURIComponent(id)}/connect?lobby=1`, location.href);
    url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    let s; try {s = new WebSocket(url);} catch {return;}
    s.table = id; socket = s;
    s.addEventListener("message", (event) => {
      if (socket !== s) return;
      let frame; try {frame = JSON.parse(event.data);} catch {return;}
      if (frame.type === "chat-open") {retry = 0; link = (f) => s.readyState === 1 && s.send(JSON.stringify(f));}
      else if (frame.type === "chat" || frame.type === "typing") heard(frame);
    });
    /* Lost or refused: tried again, each time later; meanwhile the lobby's own read of the table brings what was said. */
    s.addEventListener("close", () => {
      if (socket !== s) return;
      link = null; retryTimer = setTimeout(() => {if (socket === s) {socket = null; lobby(id);}}, Math.min(RETRY_MAX, 1000 * 2 ** retry++));
    });
  }
  function leaveLobby() {
    clearTimeout(retryTimer); const s = socket; socket = null;
    if (s) {link = null; try {s.close(1000, "left the lobby");} catch {}}
  }

  /* ---- hands on it ---- */
  /** The focus back in the box after a press beside it, before anything is drawn. On a touch screen a keyboard that was shut stays shut: the
      messages take it there. */
  function backToBox(from) {
    const box = from.closest("[data-chat]")?.querySelector(".cm-chat-input");
    if (!box || box.disabled || document.activeElement === box) return;
    (matchMedia("(pointer:coarse)").matches && panel?.contains(box) ? part("list") : box).focus({preventScroll: true});
  }
  /* A press on Send, or beside it in its row, never takes the caret out of the box. */
  document.addEventListener("mousedown", (event) => {
    if (event.target.closest?.(".cm-chat-form, .cm-chat-again, .cm-chat-newer") && !event.target.closest(".cm-chat-input")) event.preventDefault();
  });
  document.addEventListener("click", (event) => {
    const act = event.target.closest?.("[data-chat-act]")?.dataset.chatAct;
    if (!act) return;
    if (act === "again") {
      const line = outbox.find((l) => l.key === Number(event.target.closest("[data-line]").dataset.line));
      backToBox(event.target); if (line) {line.state = "sending"; error = "";} paint(); told(); post(); return;
    }
    if (act === "newer") {backToBox(event.target); atEnd = true; newBelow = false; paint(); markRead(); return;}
    if (act === "close" && C.chat.onClose && where === "board") {C.chat.onClose(); return;}
    keep(OPEN_KEY, act === "open" ? "open" : "shut");
    show(act === "open", {focus: true});
    if (act === "close") tab.focus({preventScroll: true});
  });
  document.addEventListener("input", (event) => {if (event.target?.matches?.(".cm-chat-input")) {error = ""; write(event.target.value); nowTyping();}});
  document.addEventListener("submit", (event) => {
    if (!event.target.matches?.("[data-chat-form]")) return;
    event.preventDefault(); backToBox(event.target); send();
  });
  /* First, on the window, before the board's own listeners: a key pressed in the chat is the chat's. What the key does by itself
     (the letter, Enter sending, Tab to the next control) still happens. Escape puts the panel away; in the drawer it leaves the box. */
  addEventListener("keydown", (event) => {
    const at = event.target.closest?.("[data-chat]");
    if (!at) return;
    event.stopPropagation();
    if (event.key !== "Escape" || event.isComposing) return;
    event.preventDefault();
    if (at === panel) panel.querySelector("[data-chat-act=close]").click(); else event.target.blur();
  }, true);
  document.addEventListener("visibilitychange", seen);
  /* A phone's keyboard covers the foot of the page without making the page shorter: the lobby's sheet stands on it. */
  globalThis.visualViewport?.addEventListener("resize", () => {
    const v = globalThis.visualViewport; panel?.style.setProperty("--keyboard", `${Math.max(0, Math.round(innerHeight - v.height - v.offsetTop))}px`);
    if (atEnd && panel && !panel.hidden) part("list").scrollTop = part("list").scrollHeight;
  });

  C.chat = {
    table, heard, module,
    /** The panel shows its messages again (it was slim beside a question): at the newest, and read. */
    settle() {paint(); seen();}, mount, show, reset, lobby, leaveLobby, markRead, unread, writing,
    on: (fn) => listeners.add(fn),
    /** How a typing frame is sent: the board's socket, while the board is up. */
    linkBy(fn) {leaveLobby(); link = fn;},
    get panel() {return panel;}, get open() {return open;}, get where() {return where;},
    isMine,
    /** The page is left: the panel goes with it; what was said and half written waits for the table to come back. */
    away() {if (panel) panel.inert = false; leaveLobby(); stopTyping(); where = null; open = false; if (panel) panel.hidden = true; delete C.main.dataset.chatBeside;},
    onClose: null, sayOnBoard: null,
  };
});
})();
