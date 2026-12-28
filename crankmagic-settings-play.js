/* SETTINGS' PLAY CARD (ROB-99, October 18, 2026).
 * Play and Workshop now own separate files. Keeping this card inside the general
 * Settings module made two sessions edit the same implementation.
 *
 * The Settings page calls settingsPlayCard with its existing section renderer.
 * This feature owns only Play markup and the handlers for its saved preferences.
 * It reads preferences each time Settings renders, so a changed account or a
 * saved preference cannot leave a captured value on screen.
 *
 * The alternative was a second Settings page. That would change navigation for
 * a file-ownership problem, so the existing page, section order and labels stay.
 * Step-by-step and overlay values keep the same preference keys and merge rules;
 * drawer configuration still opens the board's existing module editor.
 *
 * tests/settings-r3.mjs exercises the rendered card and persistence in Chromium.
 * The associated break removes this registration and must fail that suite.
 */
(globalThis.CrankFeatures ||= []).push(function(C){
const {button:b,actions,notice,commit}=C;
C.settingsPlayCard=card=>{
  const p=C.state.preferences||{},stepByStep=(p.play||{}).stepByStep===true;
  const overlay=Number.isFinite(Number((p.play||{}).overlay))?Math.min(100,Math.max(0,Number((p.play||{}).overlay))):60;
  return card('play','Play',
      `<div class="cm-settings-row"><button type="button" class="v-button cm-chip-toggle" data-action="set-step-by-step" role="switch" aria-checked="${stepByStep}">Stop at every step of my turn: ${stepByStep?'On':'Off'}</button></div>`
      +`<div class="cm-settings-row">${C.sideDrawerSettings?b('Set Side Drawer Modules','board-modules-settings'):''}</div>`
      +(C.tableTools?.MATS?(()=>{const mine=C.tableTools.rememberedMat()||'felt';return `<p class="cm-settings-label">Play mat</p><div class="cm-settings-row"><label class="cm-settings-slider">Your play mat<select data-settings-mat aria-label="Your play mat">${C.tableTools.MATS.map(([k,name])=>`<option value="${C.esc(k)}"${k===mine?' selected':''}>${C.esc(name)}</option>`).join('')}</select></label></div><p class="cm-muted">The mat your seat plays on, seen by everyone at the table. This device puts it on your seat at your next table; in a game, Settings changes it for that table too.</p>`;})():'')
      +(()=>{const S=globalThis.CrankStage;if(!S?.resolution)return '';const v=S.resolution(),R=S.RESOLUTION;
        /* Graphics resolution: this device's, handled by crankmagic-stage.js (Rob, 2026-10-25). */
        return `<p class="cm-settings-label">Graphics</p><div class="cm-settings-row"><label class="cm-settings-slider">Graphics resolution<input type="range" min="${R.min}" max="${R.max}" step="10" value="${v}" data-stage-resolution aria-label="Graphics resolution" aria-valuetext="${v}%"><output>${v}%</output></label></div><p class="cm-muted">${R.min}% – ${R.max}% of the screen's pixels for the 3D table · higher is sharper and works the graphics card harder · this device</p>`
          /* The landscape's motion (ROB-682): this device's too, and the stage's own handler. A still has none to switch. */
          +(!S.landMotion||!S.landDraw()?'':S.landDraw()!=='engine'?`<p class="cm-muted">The Meadow is a still picture on this device: no graphics card is in use.</p>`
            :`<div class="cm-settings-row"><button type="button" class="v-button cm-chip-toggle" data-stage-land-motion role="switch" aria-checked="${S.landMotion()}">Landscape motion: ${S.landMotion()?'On':'Off'}</button></div><p class="cm-muted">The Meadow's water, wind and cloud shadows. Off, the land stands still and the graphics card rests between moves · this device</p>`);})()
      +(()=>{const pl=p.play||{},on=pl.holograms!==false,fx=Number.isFinite(Number(pl.effects))?Math.min(100,Math.max(0,Math.round(Number(pl.effects)))):60;
        /* THE HOLOGRAMS (ROB-369, H0): the creatures in combat stand up from their cards in the 3D view; Effects is the smoke and glow over them (crankmagic-holo.js). */
        return `<p class="cm-settings-label">Holograms</p><div class="cm-settings-row"><button type="button" class="v-button cm-chip-toggle" data-action="set-holograms" role="switch" aria-checked="${on}">Holograms in combat: ${on?'On':'Off'}</button></div>`
          +`<div class="cm-settings-row"><label class="cm-settings-slider">Effects<input type="range" min="0" max="100" step="1" value="${fx}" data-settings-effects aria-label="Effects" aria-valuetext="${fx===0?'off':fx+'%'}"><output>${fx===0?'Off':fx+'%'}</output></label></div>`
          +`<p class="cm-muted">In the 3D view, each attacker and blocker stands up from its card as its art in light and goes at what it attacks. Effects is the glow under them and the smoke where they clash: off at the left. Reduce motion keeps them still on their cards, with no smoke.</p>`;})()
      +(C.hudTextScaleSlider?`<p class="cm-settings-label">HUD</p><div class="cm-settings-row">${C.hudTextScaleSlider()}</div>`:'')
      +`<p class="cm-settings-label">Overlay</p><div class="cm-settings-row"><label class="cm-settings-slider">Callouts over the table<input type="range" min="0" max="100" step="1" value="${overlay}" data-settings-overlay aria-label="Callouts over the table" aria-valuetext="${overlay===0?'off':overlay+'%'}"><output>${overlay===0?'Off':overlay+'%'}</output></label></div>`
      +`<p class="cm-muted">What just happened at the table, called out in a word over the board: an attack coming in, a hit, a spell countered, your turn. Off at the left; louder and longer toward the right. Reduce motion shows each one without its entrance.</p>`
      +`<p class="cm-muted">Off, a step of your turn with nothing in it for you to do passes by itself, and the table stops where there is something: a land to play, a spell you can pay for, an attack. On, it stops at every step (upkeep, draw, main, combat, the end step), and you move on from each one yourself. Either way your turn never ends by itself: in your end step the button reads End turn. At a table, from its next step.</p>`
      +`<div class="cm-settings-row cm-settings-defaults">${b('Restore default settings','restore-play-defaults')}</div><p class="cm-muted">Every Play setting back to its default. Decks and data stay.</p>`);
};
/* RESTORE DEFAULT SETTINGS (ROB-699; Rob, 2026-12-25: "add a 'restore default settings' button in the settings screen. This
   resets all Play settings, not decks or data."). Every Play setting is one of two kinds: a key this device keeps
   (PLAY_KEYS, and the zone splits by PLAY_PREFIXES), or the account's Play preferences (`play`: stop at every step, the
   callouts, the drawer layout), which sync with the library. Forgetting a key gives the code's own default back, since each
   reader falls back to it; `play` emptied does the same for the preferences. Nothing else is touched: decks, the collection,
   games and their records, the load, the account, the theme and the Workshop's views stay. Rob, 2026-12-25, asked on ROB-699
   whether three more are Play: "To both", yes to all three, so they are reset too: Reduce motion (`reduceMotion`, off), the
   default card size (`cm-card-scale`, and the Table's old S/M/L it carries over from), and cards moved by hand in a game
   (their rows and spots, by prefix). The board, the stage and the
   sound take the defaults at once (C.playDefaultsLive, crankmagic-board.js); the audio player writes its defaults back as it
   applies them, so the keys are forgotten again after it. tests/settings-play-defaults.mjs sets each one and proves the reset. */
const PLAY_KEYS=[
  /* the board: view, camera, Focus mat, sizes, drawers, stops */
  'cm-board-view','cm-board-tilt-v5','cm-board-tilt-v4','cm-board-tilt-v2','cm-board-zoom-v2','cm-stage-card-size-v2','cm-stage-reach-v1','cm-board-area-v1',
  'cm-board-scale:board','cm-board-scale:hand','cm-card-scale:board','cm-play-hud-scale','cm-board-history-text','cm-board-spacing',
  'cm-board-mat-rect-v1','cm-board-focus-box-v1','cm-board-mat-side-v1','cm-board-hold','cm-board-skip-empty','cm-play-left-drawer','cm-board-pane',
  'cm-board-panel-w','cm-board-module-h','cm-board-desk-card','cm-board-split:panel','cm-board-split:side','cm-board-life-shut',
  /* the stage: background (the landscape by default), graphics resolution, landscape motion; and the table design a
     browser kept before the designs went with the rooms (ROB-705), forgotten here like the older tilts */
  'cm-stage-background','cm-stage-table','cm-stage-resolution','cm-stage-land-motion',
  /* the table: your play mat, and only playable decks in the deck picker */
  'cm-mat','cm-table-deck-playable',
  /* the sound: effects, music, mute */
  'crankmagic-audio-sfx','crankmagic-audio-bgm','crankmagic-audio-muted',
  /* the default card size, everywhere a view has not set its own (Rob, ROB-699), and the old S/M/L it is carried over from */
  'cm-card-scale','cm-tabletop-size'];
/* the board's zone splits, and cards moved by hand in a game: their rows and their spots (Rob, ROB-699) */
const PLAY_PREFIXES=['cm-board-zone-split:','cm-card-rows:','cm-card-spots:'];
C.PLAY_DEFAULTS={keys:PLAY_KEYS,prefixes:PLAY_PREFIXES};
const forgetPlayKeys=()=>{try{const gone=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(PLAY_KEYS.includes(k)||PLAY_PREFIXES.some(p=>k.startsWith(p)))gone.push(k);}gone.forEach(k=>localStorage.removeItem(k));}catch{/* no storage: nothing kept to forget */}};
C.restorePlayDefaults=async()=>{
  forgetPlayKeys();
  const p=C.state.preferences||{};
  if(Object.keys(p.play||{}).length||p.reduceMotion)await commit({type:'preferences',values:{play:{},reduceMotion:false}},{renderView:false});
  C.playDefaultsLive?.();
  forgetPlayKeys();
};
actions['restore-play-defaults']=()=>C.form('Restore default settings','<p class="cm-full" id="cm-play-defaults-ask">Reset all Play settings to their defaults? Your decks and data stay.</p>',async()=>{
  await C.restorePlayDefaults();
  notice('Play settings are back to their defaults. Your decks and data are as they were.');
  C.redrawSettings?.('gameplay');
  /* The page under the window takes the motion and the card size too; a live table has taken its own (playDefaultsLive) and is not redrawn. */
  if(['table','game'].includes(C.route().view))C.previewMotion(null);else await C.render();
},'Restore defaults');
/* STOP AT EVERY STEP OF MY TURN (Rob, 2026-10-11): kept with the preferences (`play`), and told to the room by the board
   (crankmagic-board.js, prefer). */
actions['set-step-by-step']=async()=>{const play=(C.state.preferences||{}).play||{},on=play.stepByStep!==true;await commit({type:'preferences',values:{play:{...play,stepByStep:on}}});notice(on?'Your turn now stops at every step; you move on from each yourself.':'Steps of your turn with nothing to do pass by themselves again. Your turn still never ends without you.');};
/* THE HOLOGRAMS AND THEIR EFFECTS (ROB-369): kept with the Play preferences (`holograms`, `effects`), so Restore default settings
   resets them with the rest; crankmagic-board.js reads them at each draw. */
actions['set-holograms']=async()=>{const play=(C.state.preferences||{}).play||{},on=play.holograms===false;await commit({type:'preferences',values:{play:{...play,holograms:on}}});notice(on?'Holograms on: in the 3D view, creatures in combat stand up from their cards.':'Holograms off.');};
document.addEventListener('input',ev=>{const el=ev.target.closest?.('[data-settings-effects]');if(!el)return;const n=Number(el.value);el.setAttribute('aria-valuetext',n===0?'off':n+'%');const out=el.parentElement.querySelector('output');if(out)out.textContent=n===0?'Off':n+'%';});
document.addEventListener('change',async ev=>{const el=ev.target.closest?.('[data-settings-effects]');if(!el)return;const play=(C.state.preferences||{}).play||{},n=Math.min(100,Math.max(0,Math.round(Number(el.value)||0)));await commit({type:'preferences',values:{play:{...play,effects:n}}},{renderView:false});notice(n===0?'Effects off.':`Effects at ${n}%.`);});
/* THE OVERLAY (the callouts' loudness, 0 off to 100): a slider, previewed as it moves and saved when it is let go, with
   the rest of the Play preferences (crankmagic-board.js reads play.overlay). */
document.addEventListener('input',ev=>{const el=ev.target.closest?.('[data-settings-overlay]');if(!el)return;const n=Number(el.value);el.setAttribute('aria-valuetext',n===0?'off':n+'%');const out=el.parentElement.querySelector('output');if(out)out.textContent=n===0?'Off':n+'%';});
document.addEventListener('change',ev=>{const el=ev.target.closest?.('[data-settings-mat]');if(!el||!C.tableTools?.rememberMat)return;C.tableTools.rememberMat(el.value);notice('Your play mat is set. It goes on your seat at your next table.');});
document.addEventListener('change',async ev=>{const el=ev.target.closest?.('[data-settings-overlay]');if(!el)return;const play=(C.state.preferences||{}).play||{},n=Math.min(100,Math.max(0,Math.round(Number(el.value)||0)));await commit({type:'preferences',values:{play:{...play,overlay:n}}},{renderView:false});notice(n===0?'Callouts off.':`Callouts at ${n}%.`);});
});
