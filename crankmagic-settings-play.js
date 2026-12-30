/* SETTINGS' GAMEPLAY, VIDEO AND AUDIO (ROB-724, phase 3; the Play card's file since ROB-99).
 *
 * ONE DEFINITION OF EACH ROW. The app and the table open the same window and draw the same rows from this file: a setting
 * is not written twice, so the two cannot drift. tests/settings-play-rows.mjs opens both and compares them.
 *
 * What a row cannot know by itself it asks the table for (C.playTable, crankmagic-board.js): the mat on your seat, the
 * land behind the boards, what the room is told, the sound now playing. Only two things differ at a table: Callouts has a
 * Try button, because there is a table to play it over, and Play mat says when your choice is seen.
 *
 * A setting is kept in one of two places, named by its row's `key`: the account's Play preferences (`play`, synced with
 * the library) or this device. Every one of them is put back by Restore Play defaults, below. Card sizes, HUD text, tilt
 * and zoom are not here: they are set with the table in view, in Camera (decision D6).
 */
(globalThis.CrankFeatures ||= []).push(function(C){
const {button:b,actions,notice,commit,PLAY_WORDS:W}=C,T=()=>C.playTable,play=()=>(C.state.preferences||{}).play||{};
const stored=key=>{try{return localStorage.getItem(key);}catch{return null;}};
const store=(key,value)=>{try{localStorage.setItem(key,value);}catch{/* this page only */}};
const percent=(v,none)=>{const n=Number(v);return Number.isFinite(n)?Math.min(100,Math.max(0,Math.round(n))):none;};

/* ---------- the account's Play preferences ----------
   What Settings is trying is read by the board as it draws (C.playShown), so it is seen before it is kept. */
const trying={};
/** A Play preference as it should be shown now: the one being tried in Settings, or the one kept. */
C.playShown=name=>name in trying?trying[name]:play()[name];
const pref=(id,name,kind,title,help,read,more={})=>{const get=()=>read(play()[name]);return {id,key:'account:play.'+name,kind,title,help,get,
  preview:v=>{if(v===get())delete trying[name];else trying[name]=v;T()?.redraw();},
  write:(values,v,p)=>{values.play={...(values.play||p.play),[name]:v};},keep:()=>T()?.told(),...more};};
const quiet={min:()=>0,max:()=>100,say:v=>v===0?'Off':v+'%'};

/* ---------- Side drawer modules: a row for each, Left, Right or Hidden ---------- */
const sideOf=(layout,id)=>layout.left.includes(id)?'left':layout.right.includes(id)?'right':'none';
const moduleRow=([id,title])=>id==='actions'?{id:'module-actions',kind:'value',title,value:'Always in the left drawer, so your decision stays in reach'}
  :{id:'module-'+id,key:'account:play.sidePane.'+id,kind:'seg',title,options:[['left','Left'],['right','Right'],['none','Hidden']],get:()=>sideOf(T().layout(),id),
    write:(values,v,p)=>{const was=values.play?.sidePane?.version===2&&values.play.sidePane!==p.play?.sidePane?values.play.sidePane:T().layout(),next={left:was.left.filter(x=>x!==id),right:was.right.filter(x=>x!==id)};
      if(v!=='none')next[v].push(id);
      values.play={...(values.play||p.play),sidePane:{version:2,owner:C.signedInAs?.()||null,...next,chatOffered:true}};},
    keep:()=>T().layoutKept()};
const modulesRow=()=>{const all=T().modules,layout=T().layout(),shown=all.filter(([id])=>id!=='actions'&&sideOf(layout,id)!=='none').length;
  return {id:'modules',kind:'nav',title:'Side drawer modules',help:'Which modules sit in the left and right drawers',value:shown+' shown',pane:{title:'Side drawer modules',groups:()=>[
    {columns:['Module','Left','Right','Hidden'],rows:[...all.filter(([id])=>id==='actions'),...all.filter(([id])=>id!=='actions')].map(moduleRow),note:'Reorder them with the arrows in the drawers. Hiding a module keeps what it holds.'}]}};};

/* ---------- Gameplay ---------- */
const restore=()=>`<button type="button" class="cm-set-link" data-action="restore-play-defaults">Restore Play defaults</button>`;
const device=(id,key,title,help,read,keep,more={})=>({id,key:'device:'+key,device:true,kind:'switch',title,help,get:()=>read(stored(key)),keep:v=>{keep(v);T()?.told();},...more});
C.settingsTab({id:'gameplay',icon:'⚔',label:'Gameplay',order:30,foot:restore,groups:()=>[
  {title:'Your turn',rows:[
    pref('step-by-step','stepByStep','switch','Stop at every step of my turn','Off: steps with nothing for you to do pass by themselves. Your turn never ends without you.',v=>v===true,{preview:null}),
    device('hold','cm-board-hold','Hold priority after I cast','Keep priority to respond to your own spell',v=>v==='on',v=>store('cm-board-hold',v?'on':'off')),
    device('skip-empty','cm-board-skip-empty','Skip my priority if no response is possible','Pass for me when I have nothing I could do',v=>v!=='off',v=>store('cm-board-skip-empty',v?'on':'off'))]},
  {title:`On the ${W.field}`,rows:[
    pref('callouts','overlay','slider',`Callouts over the ${W.field}`,'An attack, a hit, a counter, your turn, in a word over the board. Off at the left.',v=>percent(v,60),{...quiet,extra:()=>T()?.live()?b('Try','board-callout-demo'):''}),
    C.tableTools?.MATS&&{id:'mat',key:'device:cm-mat',device:true,kind:'select',title:`${W.playmat}`,help:T()?.mat()?'Everyone in the game sees it. Saved for this game and your next ones.':'Everyone in the game sees it. Goes on your seat in your next game.',
      options:()=>C.tableTools.MATS,get:()=>T()?.mat()||C.tableTools.rememberedMat()||'felt',preview(v){T()?.showMat(v===this.get()?null:v);},keep:v=>T()?T().keepMat(v):C.tableTools.rememberMat(v)},
    T()&&modulesRow(),
    C.confirmationsRow?.()]}]});

/* ---------- Video ---------- */
const land=S=>!S.landMotion||!S.landDraw()?null:S.landDraw()!=='engine'?{id:'land-motion',kind:'value',title:'Landscape motion',help:'The land is a still picture on this device: no graphics card is in use',value:'Still'}
  :{id:'land-motion',key:'device:cm-stage-land-motion',device:true,kind:'switch',title:'Landscape motion',help:'Water, wind and cloud shadows. Off, the land stands still.',get:()=>stored('cm-stage-land-motion')!=='off',preview(v){S.previewLandMotion(v===this.get()?null:v);},keep:v=>S.setLandMotion(v)};
C.settingsTab({id:'video',icon:'🖥',label:'Video',order:40,foot:restore,groups:()=>{const S=globalThis.CrankStage,R=S?.RESOLUTION;return [
  S&&{title:`${W.realm} view`,rows:[
    {id:'resolution',key:'device:cm-stage-resolution',device:true,kind:'slider',title:'Graphics resolution',help:`Share of the screen\'s pixels the ${W.realm} view draws. Higher is sharper and works the graphics card harder.`,min:()=>R.min,max:()=>R.max,step:10,get:()=>S.resolution(),preview:v=>S.previewResolution(v===S.resolution()?null:v),keep:v=>S.setResolution(v)},
    T()&&{id:'background',key:'device:cm-stage-background',device:true,kind:'select',title:`${W.Field}`,help:'The land you play on',
      options:()=>S.appearances.backgrounds.map(x=>{const off=!!x.land&&!S.landAvailable();return [x.id,x.name+(off?' (needs a graphics card)':''),off];}),get:()=>T().background(),preview(v){T().showBackground(v===this.get()?null:v);},keep:v=>T().keepBackground(v)},
    land(S)]},
  {title:'Combat',note:`Card sizes, HUD text, tilt and zoom are set while you look at the ${W.field}: Camera, in a game\'s header.`,rows:[
    pref('holograms','holograms','switch','Holograms in combat',`Attackers and blockers stand up from their cards in the ${W.realm} view`,v=>v!==false),
    pref('effects','effects','slider','Hologram effects','The glow under holograms and the smoke where they clash. Off at the left.',v=>percent(v,60),quiet)]}];}});

/* ---------- Audio: set before a game too ---------- */
const level=(id,bus,title,help)=>({id,key:'device:crankmagic-audio-'+bus,device:true,kind:'slider',title,help,...quiet,get:()=>Math.round(T().sound().volumes()[bus]*100),
  preview(v){T().sound().preview(bus,v===this.get()?undefined:v/100);},keep:v=>T().sound().setBusVolume(bus,v/100)});
C.settingsTab({id:'audio',icon:'🔊',label:'Audio',order:50,foot:restore,groups:()=>[
  T()?.sound()?{title:'Sound',note:'Sound starts at your first click on the board.',rows:[
    level('sfx','sfx','Sound effects',`Cards, combat and the ${W.field}\'s signals`),level('bgm','bgm','Music','Under the game and in the lobby'),
    {id:'mute',key:'device:crankmagic-audio-muted',device:true,kind:'switch',title:'Mute all',get:()=>T().sound().volumes().muted,preview(v){T().sound().preview('muted',v===this.get()?undefined:v);},keep:v=>T().keepMuted(v)}]}
  :{title:'Sound',rows:[{id:'no-sound',kind:'value',title:'Sound is not available in this browser',value:''}]}]});

/* RESTORE PLAY DEFAULTS (ROB-699; Rob, 2026-12-25: "add a 'restore default settings' button in the settings screen. This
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
  'cm-board-view','cm-board-tilt-v5','cm-board-tilt-v4','cm-board-tilt-v2','cm-board-zoom-v2','cm-stage-card-size-v2','cm-stage-reach-v1','cm-board-area-v1','cm-board-opponents-v1','cm-board-opponent-cards-v1',
  'cm-board-scale:board','cm-board-scale:hand','cm-card-scale:board','cm-play-hud-scale','cm-board-history-text','cm-board-spacing',
  'cm-board-mat-rect-v1','cm-board-focus-box-v1','cm-board-mat-side-v1','cm-board-snap-v1','cm-board-hold','cm-board-skip-empty','cm-play-left-drawer','cm-board-pane',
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
/** Whether a row's setting is one Restore Play defaults puts back. */
C.isPlaySetting=key=>key==='account:reduceMotion'||/^account:play\./.test(key||'')||PLAY_KEYS.includes(String(key||'').replace(/^device:/,''));
actions['restore-play-defaults']=()=>C.form('Restore Play defaults','<p class="cm-full" id="cm-play-defaults-ask">Reset all Play settings to their defaults? Your decks and data stay.</p>',async()=>{
  /* A choice not saved yet goes with the rest, or Save would bring it back over the default. */
  C.dropSettings?.(r=>C.isPlaySetting(r.key));
  await C.restorePlayDefaults();
  notice('Play settings are back to their defaults. Your decks and data are as they were.');
  /* The page under the window takes the motion and the card size too; a live table has taken its own (playDefaultsLive) and is not redrawn. */
  if(['table','game'].includes(C.route().view))C.previewMotion(null);else await C.render();
},'Restore defaults');
});
