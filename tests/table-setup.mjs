/* The real table setup action: preserve a created table on failure and assign only verified public lists. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {resultRecord} from '../game/room/result-record.mjs';
const source=readFileSync(new URL('../crankmagic-table.js',import.meta.url),'utf8');
let checks=0;const ok=(v,m)=>{assert.ok(v,m);checks++;};const eq2=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;};
function setup({failRules=false,unknown=[],failDeck=false,cloud=false,all=['one','two'],latest=['one','two'],random=null,cards=null,seats=null,session=null}={}){
  const requests=[],notices=[],navigations=[],storage=new Map();let rulesFailed=false,modalBody='';
  const values={hostName:'Rob',kind2:'ai',name2:'Easy AI',kind3:'ai-easy',name3:'Other AI',kind4:'none',name4:'',startingLife:'30',bracketLimit:'3',deck:''};
  const table={tableId:'table123456',phase:'selecting',youAreHost:true,seats:seats||[{seatId:0,kind:'human',occupied:true},{seatId:1,kind:'ai',occupied:true,name:'Easy AI',deck:null},{seatId:2,kind:'ai',occupied:true,name:'Other AI',deck:null}]};
  const form={values,elements:Object.fromEntries(Object.keys(values).map(k=>[k,{focus(){},setAttribute(){}}]))};
  const document={addEventListener(){},querySelectorAll:()=>[],getElementById:id=>id==='cm-table-new'?form:{textContent:''},querySelector:selector=>cloud&&selector.startsWith('meta[')?{content:selector.includes('crankmagic-play')?'cloud':'on'}:null};
  const precon=id=>({id,name:'Public '+id,releaseDate:'2026-0'+(1+all.indexOf(id)%9)+'-01',commander:[{name:'Commander '+id}],cards:cards?cards(id):[['Commander '+id,1],['Basic '+id,99]]});
  const C={esc:String,PLAY_WORDS: {field: "battlefield", Field: "Battlefield", realm: "Realm", playmat: "Playmat"}, button:()=>'',card:id=>({name:id}),actions:{close(){}},views:{},HELP:{},state:{decks:[],games:[],preferences:{}},board:{close(){C.disconnected=true;},wants:()=>true,show(){}},render:async()=>{},signedInAs:()=> 'rob@example.test',go:(view,params)=>navigations.push({view,params}),notice:(text,error,options)=>notices.push({text,error,options})};
  C.cards=()=>[];C.colors=()=>'';C.modal=(_title,body)=>{modalBody=body;};
  const context={...(session?{sessionStorage:session}:{}),...(random?{crypto:{getRandomValues:v=>{v[0]=random();return v;}}}:{}),CrankFeatures:[],performance,URLSearchParams,CSS:{escape:String},CrankAssets:{preconsLatest:'/latest',precons:'/precons',expect:v=>v},document,location:{origin:'https://example.test'},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},FormData:class{constructor(f){return Object.entries(f.values)[Symbol.iterator]();}},fetch:async(path,init={})=>{
    const body=init.body?JSON.parse(init.body):null;requests.push({path,body});
    if(path==='/latest')return Response.json({decks:latest.map(id=>({id,setName:'Newest set'}))});
    if(path==='/precons')return Response.json({decks:all.map(precon)});
    if(path==='/api/tables')return Response.json({table});
    if(path.endsWith('/rules')&&failRules&&!rulesFailed){rulesFailed=true;return Response.json({error:'Rules temporarily unavailable.'},{status:503});}
    if(path.endsWith('/known'))return Response.json({unknown:typeof unknown==='function'?unknown(body.names):Array.isArray(unknown)?unknown.filter(n=>body.names.includes(n)):unknown});
    if(path.endsWith('/deck')&&failDeck)return Response.json({error:'Above this bracket.'},{status:409});
    return Response.json({table});
  }};
  vm.runInNewContext(source,context);context.CrankFeatures[0](C);/* The New game pop-up (crankmagic-lounge.js) makes the table and hands it to the page's own setup: made here the same two steps. */
  const create=async()=>{const {table:made}=await C.tableTools.api('POST','/api/tables',{hostName:values.hostName,seats:[]});C.tableTools.keepSeat(made.tableId);await C.tableTools.finishTableSetup(made,values);};
  return {C,context,requests,notices,navigations,storage,values,table,create,markup:()=>modalBody};
}
{
  const x=setup();await x.create();
  const api=x.requests.filter(r=>r.path.startsWith('/api/'));
  assert.deepEqual(api.map(r=>r.path),['/api/tables','/api/tables/table123456/rules','/api/tables/table123456/known','/api/tables/table123456/deck','/api/tables/table123456/deck']);checks++;
  ok(api[1].body.startingLife===30&&api[1].body.bracketLimit===3,'setup saves the requested rules before verifying or readying AI decks');
  ok(new Set([api[3].body.deck.name,api[4].body.deck.name]).size===2&&[api[3],api[4]].every(r=>['Public one','Public two'].includes(r.body.deck.name)),'AI seats receive distinct public precons through the existing deck command');
  ok(api.slice(3).every(r=>r.body.deck.cards.length===99&&r.body.deck.commander.length===1),'only complete 100-card lists are assigned');
}
{
  const x=setup({failRules:true});await x.create();
  ok(x.requests.length===2&&!x.requests.some(r=>r.path.endsWith('/deck')),'a rules failure assigns no auto-ready AI deck');
  ok(x.storage.get('crankmagic-play-seat')==='table123456'&&x.navigations.at(-1).params.id==='table123456','the created table remains recoverable');
  const retry=x.notices.at(-1).options.action;ok(retry.label==='Retry rules','the failure offers the missing operation as its retry');await retry.run();
  ok(x.requests.filter(r=>r.path==='/api/tables').length===1,'retry never creates a duplicate table');
  ok(x.requests.filter(r=>r.path.endsWith('/rules')).length===2&&x.requests.filter(r=>r.path.endsWith('/deck')).length===2,'retry saves the rules and finishes the same table setup');
}
{
  const x=setup({unknown:['Basic one','Basic two']});await x.create();
  ok(!x.requests.some(r=>r.path.endsWith('/deck')),'unsupported public lists are never assigned');
  ok(x.notices.at(-1).error&&x.notices.at(-1).text.includes('no public precon is fully known'),'an unavailable playable list has an honest persistent explanation');
}
{
  const x=setup({failDeck:true});await x.create();
  ok(x.notices.at(-1).error&&x.notices.at(-1).text.includes('Above this bracket.'),'the server bracket refusal stays visible instead of pretending the AI has a deck');
  ok(x.requests.every(r=>!r.path.includes('/ai-seat')&&!r.path.includes('/advise')&&!r.path.includes('/sharing')),'automatic selection spends no AI calls and reads no private deck lists');
}
{
  const x=setup();const made={tableId:'table123456'};await Promise.all([x.C.tableTools.finishTableSetup(made,x.values),x.C.tableTools.finishTableSetup(made,x.values)]);
  ok(x.requests.filter(r=>r.path.endsWith('/rules')).length===1,'a repeated setup of the same table while it is pending runs once');
}
{
  const x=setup();x.table.seats[1].deck={name:'Already chosen'};await x.create();
  ok(x.requests.filter(r=>r.path.endsWith('/deck')).every(r=>r.body.seatId===2),'automatic assignment never overwrites a seat that already has a deck');
}
{
  const x=setup({unknown:null});await x.create();
  ok(!x.requests.some(r=>r.path.endsWith('/deck'))&&x.notices.at(-1).error,'a malformed verification reply is a recoverable failure, never an assumed playable deck');
}
{
  const x=setup();x.storage.set('crankmagic-play-seat','table123456');await x.C.actions['play-leave-confirm']({dataset:{table:'table123456'}});
  ok(x.C.disconnected&&x.storage.get('crankmagic-play-seat')==='table123456','Leave disconnects but preserves the saved table shortcut');
  ok(x.requests.length===0,'Leave invents no seat-release endpoint');
  await x.notices.at(-1).options.action.run();ok(x.navigations.at(-1).params.id==='table123456','Return after leaving resumes the same table');
}
// Generate the same owner-only records as the real room rather than inventing numeric lifecycle seats.
for(const seatId of ['s0','s1']) {
  const x=setup(),saved=[];x.C.state.decks.push({id:'own-deck',version:2});
  const r=resultRecord({tableId:'table123456',matchId:'table123456g1',
    view:{seatId,seat:Number(seatId.slice(1)),status:'finished',state:{turn:8},result:{winner:'s0',reason:'Last player standing'},seats:[{pilot:'human'},{pilot:'human'}]},
    deck:{source:{deckId:'own-deck',deckVersion:1},bracket:3,commander:['Own commander']},
    opponents:[{seatId:seatId==='s0'?'s1':'s0',name:'Other player',commanders:['Public commander'],ai:false}],now:Date.parse('2026-10-26T12:00:00Z')});
  x.C.commit=async command=>{saved.push(command);x.C.state.games.push({id:command.gameId,deckId:command.deckId});};
  const context={account:'rob@example.test',tableId:r.tableId,matchId:r.matchId,seatId};
  ok(await x.C.tableApi.fileResult(r,context),`an actual server-generated ${seatId} result is accepted`);
  ok(saved.length===1&&saved[0].gameId===r.id&&saved[0].table.seatId===seatId&&saved[0].seat===r.seat&&saved[0].playedAt===r.playedAt&&saved[0].table.deckVersion===1,`the ${seatId} record keeps canonical identity, position, server date and played version`);
  for(const invalidSeat of [0,1,'0','s4','s-1','s00','S0','']) {
    const invalid={...r,seatId:invalidSeat,id:`game:table:${r.matchId}:${invalidSeat}`};
    ok(!await x.C.tableApi.fileResult(invalid,{...context,seatId:invalidSeat}),`numeric or malformed seat ${JSON.stringify(invalidSeat)} cannot file`);
  }
  ok(!await x.C.tableApi.fileResult(r,{...context,seatId:seatId==='s0'?'s1':'s0'}),'a different canonical seat context cannot file another owner result');
  ok(saved.length===1,'rejected seat identities and context mismatch perform no write');
}
{
  const x=setup(),saved=[];x.C.state.decks.push({id:'own-deck',version:2});
  x.table.gameRecord={schema:'CrankMagicTableResult@1',id:'game:table:table123456g1:s0',tableId:'table123456',matchId:'table123456g1',seatId:'s0',source:{deckId:'own-deck',deckVersion:1},playedAt:'2026-10-26T12:00:00Z',outcome:'win',finishReason:'Last player standing',finishRank:1,turns:8,pod:2,seat:1,bracket:3,opponents:[{commanders:['Public commander']}],ai:false};
  x.C.commit=async command=>{saved.push(command);x.C.state.games.push({id:command.gameId,deckId:command.deckId});};
  await x.C.tableApi.refresh(x.table.tableId);await x.C.tableApi.refresh(x.table.tableId);
  ok(saved.length===1&&saved[0].gameId===x.table.gameRecord.id,'repeated result reads file once under the stable match and seat identity');
  ok(saved[0].type==='game'&&saved[0].table.schema==='CrankMagicTableResult@1'&&saved[0].table.deckVersion===1&&saved[0].finish===1,'automatic filing preserves the existing model command and played deck version');
  x.table.gameRecord={...x.table.gameRecord,id:'game:table:table123456g2:s0',matchId:'table123456g2',source:{deckId:'missing-local-deck',deckVersion:1}};await x.C.tableApi.refresh(x.table.tableId);
  ok(saved.length===1&&x.C.state.decks.length===1,'a result for an unavailable local deck never creates or imports a foreign deck');
}
{
  const x=setup(),saved=[];let release;const gate=new Promise(resolve=>{release=resolve;});x.C.state.decks.push({id:'own',version:3});
  const r={schema:'CrankMagicTableResult@1',id:'game:table:table123456g2:s0',tableId:'table123456',matchId:'table123456g2',seatId:'s0',source:{deckId:'own',deckVersion:2},playedAt:'2026-10-26T12:00:00Z',outcome:'loss',turns:5,pod:2,seat:1,ai:false,finishRank:null,bracket:null,finishReason:'Conceded',opponents:[{commanders:['Public opponent'],privateHand:['Hidden card']}],privateZones:{library:['Hidden library']}};
  const context={account:'rob@example.test',tableId:r.tableId,matchId:r.matchId,seatId:r.seatId};
  x.C.commit=async command=>{saved.push(command);await gate;x.C.state.games.push({id:command.gameId,deckId:command.deckId});};
  const board=x.C.tableApi.fileResult(r,context),lobby=x.C.tableApi.fileResult(r,context);ok(saved.length===1,'concurrent board and lobby observations share a single in-flight commit');release();
  ok((await board)&&(await lobby),'both observers receive the same saved result');
  ok(!JSON.stringify(saved[0]).includes('Hidden')&&!JSON.stringify(saved[0]).includes('private'),'the account command copies only allowlisted public result fields');
  ok(!await x.C.tableApi.fileResult({...r,id:'arbitrary'},context),'a noncanonical result ID cannot be filed');
  ok(!await x.C.tableApi.fileResult(r,{...context,seatId:'s1'}),'the supplied source context must match the record seat');
  ok(!await x.C.tableApi.fileResult(r,{...context,account:'other@example.test'}),'an abandoned account observation cannot file into the active library');
  x.C.state.decks[0].archived=true;ok(!await x.C.tableApi.fileResult(r,context),'an archived source deck is never selected as a current filing target');
}
{
  const x=setup({cloud:true}),slot=(cardId,quantity)=>({cardId,quantity,purpose:'main'});
  const one={id:'one',name:'One known commander',commanders:['Leader'],slots:[slot('Leader',1)]};
  const single={id:'single',name:'Single commander',commanders:['Leader'],slots:[slot('Leader',1),slot('Basic',99)]};
  const partners={id:'partners',name:'Two commanders',commanders:['Partner A','Partner B'],slots:[slot('Partner A',1),slot('Partner B',1),slot('Basic',98)]};
  ok(await x.C.play.count([one])===0,'a known one-card commander shell is Building and never counted as playable');
  ok(await x.C.play.count([single])===1,'a complete single-commander hundred uses serialized quantities without double-counting its commander');
  ok(await x.C.play.count([partners])===1,'a complete partner hundred includes both commanders exactly once');
  ok(await x.C.play.count([{...single,archived:true}])===0,'an archived hundred is not offered for play');
}
{
  const x=setup();let release,drawn=false;const gate=new Promise(resolve=>{release=resolve;});
  x.context.fetch=async()=>{await gate;return Response.json({table:x.table});};x.C.board.show=()=>{drawn=true;};
  const pending=x.C.tableApi.refresh(x.table.tableId);x.C.signedInAs=()=> 'other@example.test';release();await pending;
  ok(!drawn,'a table response from an abandoned account cannot redraw the new account page');
}
for(const change of['navigation','same-deck rerender','deck version','none']){
  const x=setup({cloud:true}),d={id:'own',version:1,name:'Own deck',commanders:['Leader'],slots:[{cardId:'Leader',quantity:1,purpose:'main'},{cardId:'Basic',quantity:99,purpose:'main'}]};x.C.state.decks.push(d);
  let route={view:'decks',params:new URLSearchParams({deck:d.id})},demoted=0,release;const gate=new Promise(resolve=>{release=resolve;}),old={isConnected:true,dataset:{deck:d.id},innerHTML:'Original line',classList:{toggle(){}},hidden:false},next={textContent:'Original next',dataset:{nextDefault:'Original next'}};let line=old;
  x.C.route=()=>route;x.C.M={readiness:()=>({complete:true})};const originalGet=x.context.document.getElementById,originalQuery=x.context.document.querySelector;
  x.context.document.getElementById=id=>id==='cm-deck-play'?line:originalGet(id);x.context.document.querySelector=selector=>selector==='#cm-deck-next .cm-bento-next-line'?next:originalQuery(selector);x.context.document.querySelectorAll=()=>[{classList:{remove(){demoted++;},add(){}},dataset:{}}];x.context.fetch=async()=>{await gate;return Response.json({unknown:[]});};
  const pending=x.C.play.deck(d);
  if(change==='navigation')route={view:'decks',params:new URLSearchParams({deck:'another'})};
  if(change==='same-deck rerender'){old.isConnected=false;line={...old,isConnected:true,innerHTML:'New current line'};}
  if(change==='deck version')x.C.state.decks[0]={...d,version:2};
  release();await pending;
  if(change==='none')ok(old.innerHTML.includes('Playable in a game')&&demoted>0,'a current same-version deck still receives its valid readiness and action styling');
  else ok(old.innerHTML==='Original line'&&next.textContent==='Original next'&&demoted===0,`a delayed readiness result after ${change} cannot mutate any deck or current Next/primary state`);
}
{
  const x=setup(),slot=(cardId,quantity)=>({cardId,quantity,purpose:'main'}),local={id:'canonical',version:3,name:'Current Decks-page name',commanders:['Leader'],slots:[slot('Leader',1),slot('Basic',98),slot('Spell',1)]};
  x.C.state.decks.push(local,{...local,id:'different-local',name:local.name,slots:[slot('Leader',1),slot('Basic',97),slot('Spell',2)]});
  x.C.sharingAvailable=()=>true;x.C.sharedDecks=async()=>[
    {id:'stale-shared-name',name:'Old commander deck name',commander:['Leader'],cards:['Spell',...Array(98).fill('Basic')]},
    {id:'same-name-different-version',name:local.name,commander:['Leader'],cards:[...Array(98).fill('Basic'),'Different spell']},
    {id:'quantity-different-version',name:'One quantity differs',commander:['Leader'],cards:[...Array(96).fill('Basic'),...Array(3).fill('Spell')]}
  ];
  await x.C.tableApi.refresh(x.table.tableId);await x.C.actions['table-deck']({dataset:{seat:'0'}});
  const markup=x.markup();
  ok(markup.includes('aria-label="Your decks"')&&!markup.includes('Your library decks'),'the chooser has one Your decks list using current local records');
  ok((markup.match(/data-action="table-use-deck"/g)||[]).length===2&&(markup.match(/Current Decks-page name/g)||[]).length===3,'distinct local decks are never merged merely because their current names match');
  ok(!markup.includes('stale-shared-name')&&!markup.includes('Old commander deck name'),'an exact expanded shared snapshot with a stale name is represented by its canonical local row only');
  ok(markup.includes('same-name-different-version')&&markup.includes('quantity-different-version'),'different shared contents and quantities remain selectable despite matching names or commanders');
  ok(markup.includes('Shared with the game')&&markup.includes('does not import it or change its access'),'genuinely shared-only choices retain their no-import permission boundary');
  ok(markup.includes('data-table-deck-playable checked')&&markup.includes('Only table-legal decks'),'the clearly labeled table-legal filter defaults on for a new device');
  ok(markup.includes('<summary>Public precons</summary>')&&(markup.match(/data-action="table-use-precon"/g)||[]).length===2,'the newer public precon catalog remains separately disclosed and available');
  x.storage.set('cm-table-deck-playable','off');await x.C.actions['table-deck']({dataset:{seat:'0'}});
  ok(!x.markup().includes('data-table-deck-playable checked'),'an explicit device opt-out is preserved when the chooser reopens');
}
/* ROB-666 (Rob, 2026-12-21): AI seats choose at random among every precon loaded, not only the newest release's. */
{
  /* The catalog in the chooser's order is [one (the newest release), three, two]. A random source that always answers 0
     makes Fisher-Yates turn it into [three, two, one], so the seats get three and two -- neither the seat-indexed one and
     two of before, nor the catalog's own order: the random source decides. */
  const x=setup({all:['one','two','three'],latest:['one'],random:()=>0});await x.create();
  const decks=x.requests.filter(r=>r.path.endsWith('/deck')).map(r=>[r.body.seatId,r.body.deck.name]);
  assert.deepEqual(decks,[[1,'Public three'],[2,'Public two']],'the random source orders the precons the seats are given');checks++;
}
{
  /* Over many tables, a seat is given more than one precon, and precons outside the newest release among them. */
  const seen=new Set();
  for(let i=0;i<40;i++){const x=setup({all:['one','two','three','four'],latest:['one']});await x.create();
    const decks=x.requests.filter(r=>r.path.endsWith('/deck'));
    ok(decks.length===2&&decks[0].body.deck.name!==decks[1].body.deck.name,'two AI seats are given two different precons while there are enough');
    seen.add(decks[0].body.deck.name);}
  ok(seen.size>=3&&[...seen].some(n=>n!=='Public one'),`the first AI seat's precon varies from table to table, from every precon loaded (${[...seen].sort().join(', ')})`);
}
{
  /* More AI seats than playable precons: each seat is still given one, repeating only once every one is taken. */
  const x=setup({all:['one'],latest:['one']});await x.create();
  const decks=x.requests.filter(r=>r.path.endsWith('/deck'));
  ok(decks.length===2&&decks.every(r=>r.body.deck.name==='Public one'),'with one playable precon, both AI seats are given it');
}
{
  /* Only precons the table can play every card of are chosen, wherever in the catalog they are. */
  const x=setup({all:['one','two','three'],latest:['one'],unknown:['Basic one','Basic two']});await x.create();
  const decks=x.requests.filter(r=>r.path.endsWith('/deck'));
  ok(decks.length===2&&decks.every(r=>r.body.deck.name==='Public three'),'an older precon the table can play is given when the newest cannot be');
}
{
  /* Every precon names thousands of cards: the table is asked in parts of at most 2000 names (its own limit), and an unknown
     name in a later part still keeps its deck from being chosen. */
  const ids=Array.from({length:50},(_,i)=>'p'+i);
  const cards=id=>[['Commander '+id,1],...Array.from({length:99},(_,i)=>[`${id} card ${i}`,1])];
  /* Every deck but p0 (the newest release's, so the first part's) has a name the table cannot play; most of those are asked
     in a later part, so only a joined answer leaves p0 the one deck to give. */
  const x=setup({all:ids,latest:['p0'],cards,unknown:ids.filter(id=>id!=='p0').map(id=>`${id} card 98`)});await x.create();
  const asks=x.requests.filter(r=>r.path.endsWith('/known'));
  ok(asks.length===3&&asks.every(r=>r.body.names.length<=2000)&&asks.reduce((n,r)=>n+r.body.names.length,0)===50*100,`the ${50*100} names are asked in ${asks.length} parts of at most 2000`);
  ok(asks.every(r=>JSON.stringify(r.body).length<64*1024),'each part fits the door\'s 64 KB');
  /* The real precons, in parts of 2000 (ROB-677): the largest part is well under the door's 64 KB. */
  const real=JSON.parse(readFileSync(new URL('../data/precons.json',import.meta.url),'utf8')).decks;
  const every=[...new Set(real.flatMap(d=>[...d.commander.map(c=>c.name),...d.cards.map(([n])=>n)]))];
  const largest=Math.max(...Array.from({length:Math.ceil(every.length/2000)},(_,i)=>new TextEncoder().encode(JSON.stringify({names:every.slice(i*2000,i*2000+2000)})).length));
  ok(largest<56*1024,`every precon's ${every.length} names in parts of 2000: the largest is ${largest} bytes, under the door's 64 KB with room to grow`);
  const decks=x.requests.filter(r=>r.path.endsWith('/deck'));
  ok(decks.length===2&&decks.every(r=>r.body.deck.name==='Public p0'),'a deck with a name unknown in a later part is never chosen');
}
{
  /* A malformed answer to any part is a failure, never a deck assumed playable. */
  const ids=Array.from({length:25},(_,i)=>'p'+i);
  const cards=id=>[['Commander '+id,1],...Array.from({length:99},(_,i)=>[`${id} card ${i}`,1])];
  const x=setup({all:ids,latest:['p0'],cards});let n=0;const fetch0=x.context.fetch;
  x.context.fetch=async(path,init)=>{if(String(path).endsWith('/known')&&++n===2)return Response.json({nothing:true});return fetch0(path,init);};
  await x.create();
  ok(!x.requests.some(r=>r.path.endsWith('/deck'))&&x.notices.at(-1).error&&x.notices.at(-1).text.includes('Deck verification is unavailable'),'a malformed second part assigns nothing and says so');
}
{
  /* The chooser offers every precon: the newest release open, every other one folded away, newest first. */
  const x=setup({all:['one','two','three'],latest:['two']});await x.C.tableApi.refresh(x.table.tableId);await x.C.actions['table-deck']({dataset:{seat:'1'}});
  const markup=x.markup(),latestList=markup.split('data-precon-group="latest"')[1].split('</ul>')[0],olderList=markup.split('data-precon-group="older"')[1].split('</ul>')[0];
  ok((markup.match(/data-action="table-use-precon"/g)||[]).length===3,'every precon loaded is in the chooser, so an AI seat can be changed to any of them');
  ok(latestList.includes('precon:two')&&!latestList.includes('precon:one')&&!latestList.includes('precon:three'),'the newest release is listed first, on its own');
  ok(markup.includes('<details class="cm-table-precon-older"><summary>Every other precon (2)</summary>')&&olderList.indexOf('precon:three')<olderList.indexOf('precon:one')&&olderList.indexOf('precon:one')>=0,'every other precon is folded away, the most recently released first');
}
/* ONLY THE PRECONS (Rob, 2026-12-21, ROB-669: "only the precons are the population AI randomly selects from ... by default,
   only precons"): no deck but a precon is in the AI pool, a seat's persona does not choose, and the chooser lists no other
   deck of CrankMagic's own beside the precons. */
{
  const seats=[{seatId:0,kind:'human',occupied:true},{seatId:1,kind:'ai',occupied:true,name:'Sable',persona:'sable',deck:null},{seatId:2,kind:'ai',occupied:true,name:'June',persona:'june',deck:null}];
  const x=setup({seats,all:['one','two','three']});await x.create();
  const decks=x.requests.filter(r=>r.path.endsWith('/deck')).map(r=>r.body.deck);
  ok(decks.length===2&&decks.every(d=>['Public one','Public two','Public three'].includes(d.name)),`a seat with a persona is given a precon, like any other (${decks.map(d=>d.name).join(', ')})`);
  ok(decks.every(d=>Object.keys(d).sort().join()==='cards,commander,name'),'and sent as a precon is: its name and its list');
  const data=x.requests.map(r=>r.path).filter(p=>!p.startsWith('/api/'));
  eq2([...new Set(data)].sort(),['/latest','/precons'],'the AI pool is read from the precons alone');
}
{
  const x=setup({all:['one','two','three'],latest:['two']});x.C.state.decks=[];await x.C.tableApi.refresh(x.table.tableId);await x.C.actions['table-deck']({dataset:{seat:'1'}});
  const markup=x.markup(),groups=[...markup.matchAll(/data-precon-group="([a-z]+)"/g)].map(m=>m[1]);
  eq2(groups,['latest','older'],'the chooser lists the newest precons and every other precon, and nothing else of CrankMagic\'s own');
  ok(!/House decks|house deck/i.test(markup),'no house decks anywhere in it');
}
/* EACH NAME ONCE A TABLE (ROB-677): the AI seats' decks and two opens of Choose a deck ask the table about the precons'
   names once; a malformed answer is not kept, so the next question asks again. */
{
  const x=setup({all:['one','two','three']});x.C.state.decks=[];await x.create();
  const known=()=>x.requests.filter(r=>r.path.endsWith('/known'));
  const first=known().length;
  ok(first>=1,`the AI seats' decks ask the table which names it cannot play (${first})`);
  for(let i=0;i<2;i++){await x.C.tableApi.refresh(x.table.tableId);await x.C.actions['table-deck']({dataset:{seat:'0'}});await new Promise(r=>setTimeout(r,0));}
  eq2(known().length,first,'opening Choose a deck twice asks it nothing more: every answer is kept for the table');
  const asked=new Set(known().flatMap(r=>r.body.names));
  eq2(known().reduce((n,r)=>n+r.body.names.length,0),asked.size,'and no name is asked twice');
}
{
  let good=false;const x=setup({all:['one','two'],unknown:()=>good?[]:'not a list'});x.C.state.decks=[];await x.create();
  ok(x.requests.filter(r=>r.path.endsWith('/deck')).length===0,'a malformed answer seats no deck');
  const before=x.requests.filter(r=>r.path.endsWith('/known')).length;good=true;
  await x.C.tableTools.autoDeckAI(x.table);
  ok(x.requests.filter(r=>r.path.endsWith('/known')).length>before&&x.requests.filter(r=>r.path.endsWith('/deck')).length>=1,'and is not kept: the next question asks again, and the seat gets its precon');
}
/* ...FOR EVERY TABLE OF ITS KIND, ONCE A SESSION (ROB-677): every table of one kind answers alike, so the answers are kept
   for the kind in the tab's session; a reload and a second table ask nothing again, a playtest table is asked for itself, two
   questions at once never ask a name twice, and nothing malformed, kept or stored, is ever taken as an answer. */
const sessionStub=()=>{const m=new Map();return {m,getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};};
const knownAsks=(x)=>x.requests.filter(r=>r.path.endsWith('/known'));
{
  const session=sessionStub();
  const a=setup({all:['one','two','three'],session});a.C.state.decks=[];await a.create();
  ok(knownAsks(a).length>=1&&session.m.has('crankmagic-known-table'),'the first table\'s answers are kept in the tab\'s session');
  const b=setup({all:['one','two','three'],session});b.C.state.decks=[];await b.create();
  eq2(knownAsks(b).length,0,'a reload and a second table of the same kind ask nothing again');
  ok(b.requests.filter(r=>r.path.endsWith('/deck')).length>=1,'and its AI seats still get their precons');
  const c=setup({all:['one','two','three'],session});c.table.playtest=true;c.C.state.decks=[];await c.create();
  ok(knownAsks(c).length>=1&&session.m.has('crankmagic-known-playtest'),'a playtest table, which can play more, is asked for itself');
}
{
  const x=setup({all:['one','two']});x.C.state.decks=[];
  await Promise.all([x.C.tableTools.autoDeckAI(x.table),x.C.tableTools.autoDeckAI(x.table)]);
  const names=knownAsks(x).flatMap(r=>r.body.names);
  ok(names.length>0&&names.length===new Set(names).size,'two questions at once wait their turn, and no name is asked twice');
}
{
  const session=sessionStub();let good=false;
  const x=setup({all:['one','two'],unknown:()=>good?[]:'not a list',session});x.C.state.decks=[];await x.create();
  ok(!session.m.has('crankmagic-known-table'),'a malformed answer is not stored in the session');
  for(const stored of['not json','{"Commander one":"yes","Basic one":1}','[true]']){
    const s2=sessionStub();s2.setItem('crankmagic-known-table',stored);good=true;
    const y=setup({all:['one'],unknown:()=>[],session:s2});y.C.state.decks=[];await y.create();
    ok(knownAsks(y).some(r=>r.body.names.includes('Commander one')),`a stored value that is not an answer (${stored}) is asked again`);
  }
}
console.log(`table-setup: ${checks} checks passed; ordered setup, reconnect recovery and idempotent owner result filing.`);
