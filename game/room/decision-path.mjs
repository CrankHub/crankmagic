/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* Typed presentation facts for one legal alternative. Never split a rendered sentence to recover rules.
   The consumer filters complete alternatives, so restrictions across modes, targets and costs survive. */
import {targetName} from '../engine/script/bind.mjs';
import {paymentWords} from '../engine/rules/mana.mjs';
import {castTapPlans, priceWords} from '../engine/rules/actions.mjs';
import {abilityWords} from './instruction.mjs';

export function decisionPath(state, choice, option, action, script) {
  const path=[];
  const add=(key,value,label,kind=key)=>path.push({key,value,label:String(label),kind});
  const name=id=>state.objects[id]?.faceDown ? 'Face-down card' : state.objects[id]?.card ?? 'Card';
  const card=(key,id,kind)=>add(key,id,name(id),kind);
  if (action) {
    if(action.objectId!==undefined)card('source',action.objectId,'source');
    add('action',action.kind,({cast:'Cast',activate:'Activate','activate-mana':'Tap for mana','play-land':'Play'})[action.kind] || option.label);
    if(action.abilityId!==undefined)add('ability',action.abilityId,abilityWords(state,action) || option.label);
    if(action.kind==='cast'){
      const methods=['convoke','delve'].filter(key=>action[key]);
      add('payment-method',methods,methods.length ? methods.map(key=>({convoke:'Convoke',delve:'Delve'})[key]).join(' / ') : 'Mana cost','casting');
      // What the creatures picked leave is tapped for (rules/actions.mjs, convokeTaps; ROB-762): what is paid in mana is not the printed cost.
      if(action.convoke && action.autoTap)add('cost:convoke-rest',true,'Tap mana sources for the rest','cost');
    }
    // These facts choose a spell's face or its alternative casting method before its modes.
    // A split card's half (CR 709.3; Expansion // Explosion) is chosen the same way, named by the offer's label.
    for(const field of ['adventure','face','half','disguise','alternative','free','flashback','escape']) if(action[field]!==undefined && action[field]!==false) {
      const ability=field==='alternative' ? state.objects[action.objectId]?.abilities?.[action[field]] : null;
      add(`cast:${field}`,action[field],ability?.text || ({adventure:option.label,face:option.label,half:option.label,disguise:'Face down',free:'Without paying its mana cost',flashback:'Flashback',escape:'Escape'})[field] || field,'casting');
    }
    // Beside an alternative cost that is tapped for too (rules/actions.mjs, alternativeTaps; ROB-762), the printed cost is a pick by its own name.
    const own=action.kind==='cast' && action.autoTap && state.alternativeTaps===true && !['adventure','half','disguise','alternative','flashback','escape'].some(f=>action[f]!==undefined && action[f]!==false) ? state.objects[action.objectId] : null;
    if(own?.abilities?.some(a=>a.rule==='alternative-cost'))add('printed-cost',true,`Mana cost ${own.manaCost}`,'casting');
  }
  const modes=action?.modes ?? option.modes;
  if(Array.isArray(modes)) {
    add('mode-count',modes.length,modes.length ? `Choose ${modes.length}` : 'Choose none','count');
    modes.forEach((mode,i)=>add(`mode:${i}`,mode,script?.modal?.modes?.[mode]?.text || `Mode ${mode+1}`,'mode'));
  }
  if(action?.x!==undefined)add('x',action.x,`X = ${action.x}`,'amount');
  if(action?.gift!==undefined)add('gift',action.gift,state.players[action.gift]?.name || 'Opponent','player');
  const targets=action?.targets ?? option.targets;
  (targets || []).forEach((group,i)=>{
    const list=Array.isArray(group)?group:[group];
    // A counted target is a later server question, never a fabricated target here.
    if(list.some(t=>t?.kind==='choose'))return;
    if(!list.length)add(`target:${i}:count`,0,'No targets','target');
    list.forEach((target,j)=>{
      if(target){
        const owner=target.kind==='object' ? state.players[state.objects[target.id]?.controller]?.name : null;
        add(`target:${i}:${j}`,[target.kind,target.id],`${targetName(state,target)}${owner?` · ${owner}`:''}`,'target');
      }
    });
  });
  for(const [kind,ids] of Object.entries(action?.costChoice || {})) {
    if(kind==='counter')add('cost:counter',ids,`${ids} counter`,'cost');
    else [].concat(ids).forEach((id,i)=>card(`cost:${kind}:${i}`,id,kind));
  }
  /* Kicked or not (CR 702.33a) is said, both ways: its cost alone was a button that read "1" (ROB-734). */
  const kicks=action?.kind==='cast' && (state.objects[action.objectId]?.spell?.additionalCost ?? []).some(a=>a?.atom==='kicker' || a?.atom==='multikicker');
  const more=String(action?.extraMana ?? '').replace(/\{-\d+\}/g,'');
  if(kicks)add('cost:kicked',action.kicked ?? 0,!action.kicked?'Not kicked':`Kicked${action.kicked>1?` ${action.kicked} times`:''}${more?`: pay ${more} more`:''}`,'cost');
  if(action?.extraMana)add('extra-mana',action.extraMana,more?`Pay ${more} more`:action.extraMana,'mana');
  if(action?.harmonize!==undefined)card('cost:harmonize:0',action.harmonize,'harmonize');
  /* The other facts that make one cast or activation another offer (offerEquals in rules/actions.mjs), each its own node,
     so two legal offers never share a path: beholding (CR 701.4a; Dispelling Exhale) against paying the other choice, life
     paid for an additional cost, a cost paid more times (CR 702.56a), offspring (CR 702.175a), escalate (CR 702.120a),
     teamwork's creatures (ROB-593), a {0} equip (ROB-600), the permission it is cast through, and the type it is cast as. */
  if(action?.behold)add('cost:behold',action.behold,`Behold ${action.behold}`,'cost');
  if(action?.extraLife)add('cost:life',action.extraLife,`Pay ${action.extraLife} life`,'cost');
  if(action?.replicated)add('cost:replicated',action.replicated,`Paid ${action.replicated} time${action.replicated===1?'':'s'}`,'cost');
  if(action?.offspring)add('cost:offspring',true,'Offspring','cost');
  if(action?.escalate)add('cost:escalate',[action.escalate,action.escalateTap ?? 0],`Escalate ${action.escalate}`,'cost');
  if(action?.teamwork!==undefined && action.teamwork!==null)add('cost:teamwork',action.teamwork,'Teamwork','cost');
  if(action?.freeEquip)add('cost:free-equip',true,'Equip for {0}','cost');
  if(action?.via!==undefined && action.via!==null)card('via',action.via,'permission');
  if(action?.asType)add('cast:as-type',action.asType,`As ${action.asType}`,'casting');
  // Cards spliced onto an Arcane spell (CR 702.47a; Desperate Ritual), each named.
  (action?.spliced || []).forEach((id,i)=>card(`cost:splice:${i}`,id,'splice'));
  if(action?.produce!==undefined)add('produce',action.produce,paymentWords({mana:action.mana || {},life:0}),'mana');
  if(action?.payWith!==undefined)add('payment',action.payWith,paymentWords(action.payment || {mana:{},life:0}),'mana');
  // Cost questions carry their exact tap plan. Source identity and output are separate layers.
  const onlyPlans=action?.autoTap ? castTapPlans(state,state.priorityPlayer ?? state.awaiting?.player,action,2) : [];
  const taps=option.taps || (onlyPlans.length===1 ? onlyPlans[0].taps : []);
  taps.forEach((tap,i)=>{
    card(`mana-source:${i}`,tap.id,'mana-source');
    // tapUnits encodes a multi-mana source as C:2 or W:1+U:1. This is an engine key, not display text.
    const mana=Object.fromEntries(String(tap.color).split('+').map(part=>{const [color,count='1']=part.split(':');return [color,Number(count)];}));
    add(`mana-color:${i}`,tap.color,paymentWords({mana,life:0}),'mana');
    path.at(-1).mana=mana;
  });
  // What those sources ask besides (rules/priced-taps.mjs): life paid, damage to their player, one sacrificed. Said before it is taken.
  const price=option.price || (!option.taps && onlyPlans.length===1 ? onlyPlans[0].price : null);
  if(price) {
    const asks=[...priceWords({price}),...price.used.map(id=>`Sacrifice ${name(id)}`)];
    if(asks.length)add('mana-price',price,asks.map(words=>words.endsWith(' life') ? `Pay ${words}` : words[0].toUpperCase()+words.slice(1)).join(', '),'cost');
  }
  if(option.payment){
    const produced={};for(const n of path)for(const [color,count] of Object.entries(n.mana || {}))produced[color]=(produced[color] || 0)+count;
    const pool=Object.fromEntries(Object.entries(option.payment.mana || {}).map(([color,count])=>[color,Math.max(0,count-(produced[color] || 0))]).filter(([,count])=>count));
    // Exact source outputs need no repeated total. Surplus output still needs the chosen spending shown.
    const extra={mana:pool,life:option.payment.life || 0};
    add('mana-payment',option.payment,paymentWords(option.payment),'mana');
    const surplus=Object.entries(produced).some(([color,count])=>count>(option.payment.mana?.[color] || 0));
    path.at(-1).reviewLabel=surplus ? paymentWords(option.payment) : Object.keys(pool).length || extra.life ? paymentWords(extra) : '';
  }
  if(!action && !modes && !targets && !option.taps) {
    add('option',option.index,option.label,choice.cost==='pool'?'mana':'option');
  }
  return path;
}
