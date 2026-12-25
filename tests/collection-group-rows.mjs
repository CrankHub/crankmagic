// ROB-423: a Library group's count and its rows follow one rule. The Bench is a state (owned, for no deck),
// not a tag, so its lots carry no group:bench and were counted (1,304) but never listed (0).
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),M=require('../collection-model.js');
let s=M.empty(),serial=0,checks=0;
const run=(type,args={})=>{s=M.apply(s,{type,id:'t'+(++serial),at:'2026-12-11T00:00:00Z',...args}).state;};
const cards=[{id:'leader',name:'Leader',typeLine:'Legendary Creature — Wizard',commander:true,verified:true,colorIdentity:[],legalities:{commander:'legal'}},
  {id:'land',name:'Wastes',typeLine:'Basic Land',verified:true,colorIdentity:[],legalities:{commander:'legal'}},
  {id:'ring',name:'Sol Ring',typeLine:'Artifact',verified:true,colorIdentity:[],legalities:{commander:'legal'}}];
run('cards',{cards});
run('createDeck',{deckId:'d1',name:'Deck 1',commanders:['leader'],slots:[{id:'cmd',cardId:'leader',quantity:1},{id:'lands',cardId:'land',quantity:98},{id:'rock',cardId:'ring',quantity:1}]});
run('finalize',{deckId:'d1'});
run('acquire',{lot:{id:'boxed',cardId:'ring',quantity:1}});run('fulfill',{deckId:'d1'});
run('acquire',{lot:{id:'spare',cardId:'land',quantity:4}});
run('acquire',{lot:{id:'spare2',cardId:'ring',quantity:2,printing:{finish:'foil'}}});
run('createGroup',{groupId:'binder',name:'Trade binder'});run('groupLots',{groupId:'binder',lotIds:['spare2']});
run('groupEntries',{groupId:'binder',entries:[{cardId:'land',quantity:3}]});

// The Library's rows: the projection plus each group's own entries, as crankmagic-collection.js builds them.
const all=[...M.projection(s)];for(const g of s.groups)all.push(...g.entries.map(r=>({...r,kind:'entry',groupIds:[g.id],groupId:g.id})));
const bench=s.groups.find(g=>g.template==='bench');
assert.ok(bench,'The starter groups include the Bench');checks++;
assert.ok(s.lots.every(l=>!(l.groupIds||[]).includes(bench.id)),'No lot is tagged with the Bench');checks++;
// A deck's group reads "x of y boxed" from the deck itself (groupMeta), not a sum of rows.
for(const g of s.groups.filter(g=>!s.decks.some(d=>d.groupId===g.id))){
  const read=M.stateReader(s),rows=all.filter(r=>M.inGroup(s,r,g.id,read)),listed=rows.reduce((n,r)=>n+(r.quantity||1),0);
  assert.equal(listed,M.groupSize(s,g),`${g.name}: the count matches the rows listed`);checks++;
}
const benchRows=all.filter(r=>M.inGroup(s,r,bench.id));
assert.ok(benchRows.length>0,'The Bench lists its lots');checks++;
assert.equal(M.groupSize(s,bench),6,'The Bench holds the four spare lands and the two foil rings');checks++;
assert.ok(!benchRows.some(r=>r.id==='boxed'),'A card in a deck is not on the Bench');checks++;
assert.equal(M.groupSize(s,s.groups.find(g=>g.id==='binder')),5,'A tagged group holds its tagged lots and its entries');checks++;
console.log(`collection-group-rows: ${checks} checks passed`);
