/* CHAINS, AS A VIEW OF A DECK (ROB-632). The chain canvas (crankmagic-chain-canvas.js) over a
 * deck's chains (crankmagic-chains.js), with the readings from the game engine's card scripts
 * (crankmagic-chain-steps.js). Explore's Chains mode (ROB-622) and the Library's Chains view
 * (Rob, 2026-12-11: "a fourth view option within the library") both mount it from here, so the
 * two show the same chains, the same readings and the same saved state for a deck.
 *
 *   CrankChainsView.world(loaded, C)   the graph plus the library's cards it does not know
 *   CrankChainsView.create(C, world)   one per world: chains cached by the deck's contents
 *     .keyOf(deck)                     changes when the deck's hundred change
 *     .mount(host, deck, {purposeOf})  the canvas, mounted; returns it
 *   CrankChainsView.groupDialog(C, cards, name, done)   the Add to group dialog
 *
 * No AI or model call: the same deck and graph give the same chains every time. */
(function (root) {
  "use strict";

  /* The graph plus anything in the library it does not know about -- a card imported from a
     link, or one printed after the graph snapshot -- shaped like a graph row. Every commander
     the catalog knows comes in too (ROB-214): the graph predates some of them. */
  function world(loaded, C) {
    const data = {...loaded, cards: [...loaded.cards]};
    const names = new Set(data.cards.map((c) => c.name)), ids = new Set(data.cards.map((c) => c.id));
    for (const c of C.cards()) {
      if (!names.has(c.name) && !(c.oracleId && ids.has(c.oracleId))) data.cards.push({...c, id: c.oracleId || c.id, type: c.typeLine, ci: (c.colorIdentity || []).join(''), image: c.image, isCommander: !!c.commander});
    }
    const have = new Set(data.cards.map((c) => c.name));
    for (const c of C.catalog.search('', {commander: true, limit: 100000})) {
      if (!have.has(c.name)) data.cards.push({...c, id: c.oracleId || c.id, type: c.typeLine, ci: (c.colorIdentity || []).join(''), image: c.image, isCommander: true});
    }
    /* A library or catalog card's row on the graph: by oracle id (the row's id), then by name
       for a card saved before it had one. */
    const byGraphId = new Map(data.cards.map((c) => [c.id, c]));
    const rowFor = (card) => (card ? (card.oracleId && byGraphId.get(card.oracleId)) || data.cards.find((c) => c.name === card.name) || null : null);
    return {data, byGraphId, rowFor};
  }

  /* OUT-1, OUT-4: the Add to group dialog. The entries carry no chain. */
  function groupDialog(C, chosen, defaultName, done) {
    const {form, note, select: s, esc: e} = C;
    if (!chosen.length) throw Error('There are no cards to add.');
    C.newGroupName(form(`Add ${chosen.length} card${chosen.length === 1 ? '' : 's'} to a group`,
      `${s('Collection group', 'group', [['', 'Create a new group'], ...C.state.groups.map((g) => [g.id, g.name])], '')}${C.field('New group name', 'name', defaultName)}<div class="cm-full">${note('Planned entries only. Nothing here says you own a copy.')}<p class="cm-muted">${chosen.slice(0, 12).map((c) => e(c.name)).join(' · ')}${chosen.length > 12 ? ` · and ${chosen.length - 12} more` : ''}</p></div>`,
      async (v) => {
        const cards = chosen.map((c) => C.catalog.exact(c.name)).filter(Boolean);
        if (cards.length !== chosen.length) throw Error('Some cards could not be matched to the catalog. Try Inspect card on them first.');
        const gid = v.group || 'group:' + C.uid();
        const commands = [];
        if (!v.group) commands.push({type: 'createGroup', groupId: gid, name: v.name || defaultName});
        commands.push({type: 'groupEntries', groupId: gid, cards, entries: cards.map((c) => ({cardId: c.id, quantity: 1}))});
        await C.commit({type: 'batch', commands, summary: `Added ${cards.length} card${cards.length === 1 ? '' : 's'} to a Collection group`}, {renderView: false});
        if (done) done();
      }, 'Add to group'));
  }

  function create(C, w) {
    const {data, byGraphId, rowFor} = w;
    const e = C.esc;
    /* Chains are cached by the deck's contents (risk 3): the same hundred cards are not walked
       twice. A catalog visitor row carries the catalog's `commander: true` (it CAN lead a
       deck); to the chain model that flag means THE deck's commander, passed only by id. */
    const chainCache = new Map();
    const modelRows = new Map();
    const asModel = (row) => { if (!row || row.commander !== true) return row; if (!modelRows.has(row.id)) modelRows.set(row.id, {...row, commander: false}); return modelRows.get(row.id); };
    function chainsOf(deck) {
      if (!root.CrankChains || !root.CrankGraph || !root.CrankGraph.relate) return null;
      const rows = [], libOf = new Map(), seen = new Set();
      const add = (card) => { const row = asModel(rowFor(card)); if (row && !seen.has(row.id)) { seen.add(row.id); rows.push(row); libOf.set(row.id, card.id); } };
      const lead = C.card(deck.commanders && deck.commanders[0]), leadRow = lead ? rowFor(lead) : null;
      if (lead) add(lead);
      for (const slot of deck.slots || []) if (slot.purpose === 'main') add(C.card(slot.cardId));
      const key = (leadRow ? leadRow.id : '') + '|' + [...seen].sort().join(',');
      if (!chainCache.has(key)) {
        const found = root.CrankChains.find(rows, root.CrankGraph.relate, {S: root.CrankStrategies, loops: root.CrankLoops, commanders: leadRow ? [leadRow.id] : []});
        chainCache.set(key, {key, rows, libOf, chains: found.chains});
      }
      const hit = chainCache.get(key);
      for (const [id, cardId] of libOf) hit.libOf.set(id, cardId);
      return hit;
    }
    const keyOf = (deck) => { const found = chainsOf(deck); return deck.id + '|' + (found ? found.key : ''); };

    function mount(host, deck, {purposeOf = () => null} = {}) {
      const found = chainsOf(deck);
      const owned = root.CrankFacets.owns(C.state);
      const inDeck = new Set((found ? found.rows : []).map((r) => r.id));
      /* Every commander: a partner widens the color identity and is a commander too. */
      const leads = (deck.commanders || []).map((id) => C.card(id)).filter(Boolean);
      const leadRows = leads.map((l) => rowFor(l)).filter(Boolean);
      const identity = new Set(leads.flatMap((l) => l.colorIdentity || String((rowFor(l) || {}).ci || '').split('')).filter(Boolean));
      const fits = (row) => String(row.ci || '').split('').every((x) => !x || identity.has(x));
      const commanders = leadRows.map((r) => r.id);
      const model = {S: root.CrankStrategies, loops: root.CrankLoops, commanders};
      const rowOf = (id) => asModel(byGraphId.get(id) || (found ? found.rows.find((r) => r.id === id) : null) || null);
      /* ADD-4: the three scopes, each only cards the commander's color identity allows. */
      const pools = {};
      const poolOf = (scope) => {
        if (!pools[scope]) {
          pools[scope] = scope === 'deck' ? (found ? found.rows : [])
            : data.cards.filter((row) => !inDeck.has(row.id) && fits(row) && (scope === 'owned' ? owned.has(row) : !owned.has(row))).map(asModel);
        }
        return pools[scope];
      };
      const stateKey = 'cm-chains-view:' + deck.id;
      let stored = {};
      try { stored = JSON.parse(localStorage.getItem(stateKey) || '{}') || {}; } catch { stored = {}; }
      const describe = (id) => {
        const row = rowOf(id); if (!row) return {};
        const rec = C.catalog.exact(row.name) || {};
        const own = owned.has(row);
        return {cardId: (found && found.libOf.get(id)) || rec.id || '', image: rec.image || row.image || '', cost: rec.manaCost ? C.mana(rec.manaCost, rec.typeLine || row.type || '') : '', type: rec.typeLine || row.type || '', purpose: (purposeOf(row) || {}).label || '', owned: own, status: inDeck.has(id) ? 'In deck' : own ? 'Owned' : 'Not owned', price: [rec.price, row.price].find((p) => Number.isFinite(p) && p > 0)};
      };
      const Ch = root.CrankChains, relate = root.CrankGraph.relate;
      return root.CrankChainCanvas.mount(host, {
        chains: found ? found.chains : [],
        esc: e,
        deckName: deck.name,
        state: stored,
        onState(next) {
          try { localStorage.setItem(stateKey, JSON.stringify(next)); } catch { /* private mode: the canvas lasts for the visit */ }
        },
        describe,
        /* ADD-9: the edges are the model's, recomputed for exactly the cards shown. */
        rebuild(chain, added, hidden) {
          const hide = new Set(hidden);
          const rows = [...chain.nodes.map((n) => n.id).filter((id) => !hide.has(id)), ...added].map(rowOf).filter(Boolean);
          return Ch.rebuild(chain, rows, relate, {...model, added});
        },
        /* ADD-5, ADD-6: each candidate names the other chains shown that it joins. */
        candidates(chain, target, scope, others) {
          const members = chain.nodes.map((n) => rowOf(n.id)).filter(Boolean);
          const list = Ch.candidates(relate, {...model, type: chain.type, chain: chain.id, members, pool: poolOf(scope), others: (others || []).map((o) => ({id: o.id, members: o.nodes.map((n) => rowOf(n.id)).filter(Boolean)})), ...target});
          const nameOf = (id) => (rowOf(id) || {name: ''}).name;
          return list.map((c) => {
            const d = describe(c.id);
            return {id: c.id, name: c.name, image: d.image, purpose: d.purpose, cardId: d.cardId, owned: d.owned, status: d.status, price: d.price, money: Number.isFinite(d.price) ? C.money(d.price) : '', sentence: c.via.map((v) => Ch.sentence(v, nameOf)).join(' · '), chains: c.chains, via: c.via.map((v) => ({from: v.from, to: v.to}))};
          });
        },
        /* MUL-1: the loop joins between the chains shown. */
        bridges: (shown) => Ch.bridges(shown.map((c) => ({id: c.id, members: c.nodes.map((n) => rowOf(n.id)).filter(Boolean)})), relate, model),
        /* Rob, 2026-12-09: each chain read start to end from the game engine's card scripts.
           The deck's acts and loops are found once per canvas; a chain with added cards reads
           them too. */
        read: (() => {
          const decks = new Map();
          return (chain) => {
            if (!root.CrankChainSteps || !root.CrankChainEngine || !found) return null;
            const extra = chain.nodes.map((n) => n.id).filter((id) => !inDeck.has(id)).sort();
            const key = extra.join(',');
            if (!decks.has(key)) {
              const rows = [...found.rows, ...extra.map(rowOf).filter(Boolean)];
              const deckSteps = root.CrankChainSteps.prepare(rows, new Set(commanders));
              decks.set(key, {rows, deck: deckSteps, loops: root.CrankChainSteps.loopsIn(deckSteps, root.CrankChainSteps.BUDGET)});
            }
            const d = decks.get(key);
            return root.CrankChainSteps.read(chain, d.rows, {commanders, deck: d.deck, loops: d.loops});
          };
        })(),
        save(ids, canvas) { groupDialog(C, ids.map(rowOf).filter(Boolean), canvas.label); },
        download: (name, content, type) => C.download(name, content, type)
      });
    }
    return {chainsOf, keyOf, mount};
  }

  root.CrankChainsView = {schema: 'CrankChainsView@1', world, create, groupDialog};
})(typeof globalThis !== 'undefined' ? globalThis : this);
