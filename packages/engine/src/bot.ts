import { applyAction, applyProjectedAction, getPlayerView, RuleError } from './engine.ts';
import { candidates } from './simulate.ts';
import { snapshotBattleCatalog } from './catalog-snapshot.ts';
import type { Action, CardInstance, Catalog, GameState, HeroClass, Player, PlayerId, PlayerView, PublicPlayer } from './types.ts';
import { botSearchConfig, DEFAULT_BOT_WEIGHTS } from './bot-profile.ts';
import type { BotOptions, BotWeights } from './bot-profile.ts';
import { practiceDeck } from './practice-decks.ts';
import {cardRoles} from './deck-strategies.ts';
import { getHeroPower } from './hero-powers.ts';
import { currentCost } from './costs.ts';

export const BOT_DIFFICULTIES=[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25] as const;
export type BotDifficulty=typeof BOT_DIFFICULTIES[number];
export const BOT_DIFFICULTY_NAMES:Record<BotDifficulty,string>={1:'입문',2:'쉬움',3:'보통',4:'어려움',5:'전문가',6:'전술 I',7:'전술 II',8:'전술 III',9:'전술 IV',10:'정예 I',11:'정예 II',12:'정예 III',13:'정예 IV',14:'마스터 I',15:'마스터 II',16:'마스터 III',17:'마스터 IV',18:'그랜드마스터 I',19:'그랜드마스터 II',20:'그랜드마스터 III',21:'그랜드마스터 IV',22:'챔피언 I',23:'챔피언 II',24:'챔피언 III',25:'최강 · 학습형'};
export function isBotDifficulty(value:unknown):value is BotDifficulty{
  return typeof value==='number'&&BOT_DIFFICULTIES.includes(value as BotDifficulty);
}

/** Build a hypothetical position using only information visible to the bot.
 * Unknown cards are deliberately represented by placeholders; the actual shuffled
 * decks, enemy secrets, and server RNG are never passed to the decision function. */
function imagined(view:PlayerView,catalog:Catalog,actor:PlayerId):GameState{
  const placeholder=Object.values(catalog).find(c=>c.kind==='minion'&&c.collectible!==false)?.id;
  if(!placeholder)throw new Error('AI requires a collectible minion');
  const unknown=(count:number,label:string):CardInstance[]=>Array.from({length:count},(_,i)=>({instanceId:`__bot_${label}_${i}`,cardId:placeholder}));
  const player=(p:PublicPlayer,side:string,hand:CardInstance[],secrets:CardInstance[]):Player=>({
    heroClass:p.heroClass,health:p.health,armor:p.armor,mana:p.mana,maxMana:p.maxMana,heroAttack:p.heroAttack,
    heroAttacksRemaining:p.heroAttacksRemaining,heroAttacksMadeThisTurn:p.heroAttacksMadeThisTurn,heroImmuneThisTurn:p.heroImmuneThisTurn,shadowformLevel:p.shadowformLevel,customPower:p.customPower,generationPool:p.generationPool,shadowformT1100:p.shadowformT1100,heroForm:p.heroForm,maxHealth:p.maxHealth,freeSpellsThisTurn:p.freeSpellsThisTurn,freeSpellsNextTurn:p.freeSpellsNextTurn,nextSpellDiscount:p.nextSpellDiscount,heroPowerUsed:p.heroPowerUsed,protectMinionsThisTurn:p.protectMinionsThisTurn,heroFrozenThroughTurn:p.heroFrozenThroughTurn,
    pendingOverload:p.pendingOverload,lockedMana:p.lockedMana,cardsPlayedThisTurn:p.cardsPlayedThisTurn,minionsPlayedThisTurn:p.minionsPlayedThisTurn,playedMinionTribes:p.playedMinionTribes,playedCosts:p.playedCosts,lastElementalPlayTurn:p.lastElementalPlayTurn,elementalStreak:p.elementalStreak,heroAttackedMinionThisTurn:p.heroAttackedMinionThisTurn,spellsPlayedThisTurn:p.spellsPlayedThisTurn,printedSpellsThisTurn:p.printedSpellsThisTurn,partsPlayedThisTurn:p.partsPlayedThisTurn,reservedCosts:p.reservedCosts,partIdsUsed:p.partIdsUsed,partIdsThisTurn:p.partIdsThisTurn,deployments:p.deployments,cheapOriginalSpells:p.cheapOriginalSpells,originalRemovalSpells:p.originalRemovalSpells,selfDamageHealth:p.selfDamageHealth,minionHealing:p.minionHealing,healedDeaths:p.healedDeaths,mechDeaths:p.mechDeaths,smallMechDeaths:p.smallMechDeaths,lifetimeCardUses:p.lifetimeCardUses,startingLargeMinions:p.startingLargeMinions,collectibleDeaths:p.collectibleDeaths,minionDeaths:p.minionDeaths,totalOverload:p.totalOverload,heroHealing:p.heroHealing,heroHealThisTurn:p.heroHealThisTurn,weaponDurabilityUsed:p.weaponDurabilityUsed,undeadDiedOwnTurn:p.undeadDiedOwnTurn,undeadDiedOpponentTurn:p.undeadDiedOpponentTurn,nextSecretFree:p.nextSecretFree,weapon:p.weapon,
    fatigue:p.fatigue,board:p.board,mulliganDone:p.mulliganDone,hand,secrets,deck:unknown(p.deckCount,`${side}_deck`),
  });
  const own=player(view.self,'own',view.self.hand,view.self.secrets);
  own.board=own.board.map(m=>own.deployments?.some(d=>d.instanceId===m.instanceId&&d.cardId===m.cardId)?{...m,startDeckOwner:actor}:m);
  const enemy=player(view.opponent,'enemy',unknown(view.opponent.handCount,'enemy_hand'),[]);
  return {...structuredClone({phase:view.phase,firstPlayer:view.firstPlayer,activePlayer:view.activePlayer,turn:view.turn,
    players:actor===0?[own,enemy]:[enemy,own] as [Player,Player],winner:view.winner,reason:view.reason,rng:(view.revision*2654435761)>>>0,
    nextId:1000000,nextEntryOrder:1+Math.max(0,...[...own.board,...enemy.board].map(m=>m.enteredOrder??0)),revision:view.revision,history:[]}),catalog:snapshotBattleCatalog(catalog)} as GameState;
}

function value(s:GameState,actor:PlayerId,advanced=false):number{
  if(s.phase==='finished')return s.winner===actor?100000:s.winner===null?0:-100000;
  const side=(p:Player)=>{
    const hp=p.health+p.armor;
    const survival=hp*.8-Math.max(0,12-hp)*.6-Math.max(0,5-hp)*1.8;
    const board=p.board.reduce((n,m)=>{
      const c=s.catalog[m.cardId];
      const abilities=c?.kind==='minion'&&!m.silenced?((c.spellDamage??0)*.8+(c.deathrattle?.length??0)*.65+(c.triggers?.length??0)*.65+(c.auras?.length??0)*.6+(c.freezeOnCombatDamage?.valueOf()?0.65:0)):0;
      return n+1.1+m.attack*1.05+m.health*.73+abilities+(m.keywords??[]).reduce((a,k)=>a+({taunt:.65,charge:.2,rush:.15,divineShield:1.5,windfury:m.attack*.60,stealth:.55,poisonous:1.1}[k]??0),0)-(m.frozenThroughTurn===undefined?0:.55);
    },0);
    const weapon=p.weapon?p.weapon.attack*(.8+.65*p.weapon.durability):0;
    return survival+board+weapon+p.hand.length*1.45+p.secrets.length*1.75+p.maxMana*.8-p.pendingOverload*.65-p.fatigue*.3;
  };
  const own=s.players[actor],enemy=s.players[(1-actor) as PlayerId];
  // Estimate pressure on each hero from public board and weapon only.
  const danger=(p:Player,against:Player)=>{
    const guard=p.board.filter(m=>m.keywords?.includes('taunt')&&!m.keywords?.includes('stealth')).reduce((n,m)=>n+m.health+(m.keywords?.includes('divineShield')?2:0),0);
    const pressure=Math.max(0,against.board.reduce((n,m)=>n+(m.frozenThroughTurn===undefined?m.attack*(m.keywords?.includes('windfury')?2:1):0),0)+(against.weapon?.attack??0)-guard);
    return Math.max(0,pressure-(p.health+p.armor)*.55)*1.2+Math.max(0,pressure-p.health-p.armor+1)*2;
  };
  return side(own)-side(enemy)+(advanced?danger(enemy,own)-danger(own,enemy):0);
}

type Evaluated={action:Action;score:number;result:GameState};
function options(s:GameState,actor:PlayerId,advanced:boolean):Action[]{
  const list=candidates(s,actor),p=s.players[actor];
  if(!advanced||s.phase!=='playing')return list;
  const adjacentAura=(cardId:string)=>{const c=s.catalog[cardId];return c.kind==='minion'&&c.auras?.some(a=>a.target==='adjacentFriendlyMinions');};
  const hasAdjacent=p.board.some(m=>!m.silenced&&adjacentAura(m.cardId));
  return list.flatMap(action=>{
    if(action.type!=='playCard'||action.position===undefined)return [action];
    const c=s.catalog[p.hand.find(h=>h.instanceId===action.instanceId)!.cardId];
    if(c.kind!=='minion'||!(hasAdjacent||adjacentAura(c.id)||c.battlecry?.some(e=>'target' in e&&e.target==='adjacent')||c.choices?.some(ch=>ch.effects.some(e=>'target' in e&&e.target==='adjacent'))))return [action];
    return Array.from({length:p.board.length+1},(_,position)=>({...action,position}));
  });
}
function evaluate(s:GameState,actor:PlayerId,advanced:boolean,actions:Action[]):Evaluated[]{
  const baseline=value(s,actor,advanced),p=s.players[actor],ranked:Evaluated[]=[];
  for(const action of actions){
    try{
      const result=applyAction(s,actor,action),after=result.players[actor];
      let score=value(result,actor,advanced)-baseline;
      if(action.type==='playCard'){
        const card=s.catalog[p.hand.find(h=>h.instanceId===action.instanceId)!.cardId];
        if(result.pendingChoice?.owner===actor)score+=1.65; // One available card, not hidden deck contents.
        if(after.mana>p.mana&&after.hand.some(h=>s.catalog[h.cardId].cost>p.mana&&s.catalog[h.cardId].cost<=after.mana))score+=2.3;
        if(card.kind==='minion')score+=.35;
      }
      if(action.type==='heroPower')score+=.1;
      ranked.push({action,score,result});
    }catch(e){if(!(e instanceof RuleError))throw e;}
  }
  return ranked.sort((a,b)=>b.score-a.score);
}
// Reproducible variation independent of the real game RNG and hidden cards.
function randomFor(view:PlayerView,actor:PlayerId){
  let seed=(Math.imul(view.revision+1,0x9e3779b1)^Math.imul(view.turn+1,0x85ebca6b)^actor)>>>0;
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}
const persistentValues=new WeakMap<Catalog,Map<string,number>>();
/** Evaluate ongoing effects generically from the active balance snapshot.
 * No hard-coded card names or knowledge of the real opponent's cards. */
function persistentValue(catalog:Catalog,id:string):number{
  let cache=persistentValues.get(catalog);if(!cache){cache=new Map();persistentValues.set(catalog,cache);}
  const found=cache.get(id);if(found!==undefined)return found;
  const card=catalog[id];if(card?.kind!=='minion')return 0;
  const ongoing=cardRoles({...card,attack:0,health:1,keywords:[],battlecry:undefined,choices:undefined},catalog);
  const estimate=Math.min(10,Math.max(0,ongoing.tempo*.72+ongoing.draw*.85+ongoing.removal*.65+ongoing.value*.5+ongoing.sustain*.35+ongoing.reach*.75+ongoing.synergy*.25-.6));
  cache.set(id,estimate);return estimate;
}
function weightedValue(
  s:GameState, actor:PlayerId, w:Readonly<BotWeights>, adaptive=false, openingSearch?:BotOptions['openingSearch'],
):number{
  if(s.phase==='finished')return s.winner===actor?100000:s.winner===null?0:-100000;
  // Search uses the effective attack for legal plays this turn. The board
  // and pressure scores describe resources that survive the turn boundary.
  const persistentAttack=(piece:{attack:number;temporaryAttack?:number})=>openingSearch?.separateExpiringAttack
    ? Math.max(0,piece.attack-(piece.temporaryAttack??0)) : piece.attack;
  const side=(p:Player,own:boolean)=>{
    const hp=p.health+p.armor;
    let score=hp*w.health-Math.max(0,15-hp)*w.lowHealth-Math.max(0,7-hp)*w.criticalHealth;
    for(const m of p.board){
      const c=s.catalog[m.cardId],d=c?.kind==='minion'&&!m.silenced?c:undefined;
      const ability=d?((d.spellDamage??0)*.8+(d.deathrattle?.length??0)*.75+(d.triggers?.length??0)*.9+(d.auras?.length??0)*.8+(d.freezeOnCombatDamage?.valueOf()?1:0)+(d.enrageAttack??0)*.2+(adaptive?persistentValue(s.catalog,d.id)+(d.spellAndPowerMultiplier??1)-1:0)):0;
      const attack=persistentAttack(m);
      const keys=(m.keywords??[]).reduce((a,k)=>a+({taunt:.9,charge:.15,rush:.1,divineShield:1.8,windfury:Math.max(.6,attack*.65),stealth:.75,poisonous:1.4}[k]??0),0);
      score+=w.body+attack*w.attack+m.health*w.durability+ability*w.ability+keys*w.keyword-(m.frozenThroughTurn===undefined?0:Math.max(.5,attack*.35));
      // No-attack bodies still absorb buffs and trade damage, but don't
      // contribute lane pressure until their effect is removed.
      const inactive = openingSearch?.ignoreInactiveAttackCredit && d?.noAttack && !m.keywords?.includes('taunt')
        && !d.startTurn?.length && !d.endTurn?.length && !d.triggers?.length && !d.auras?.length && !d.deathrattle?.length;
      if(d?.noAttack)score-=attack*w.attack*(adaptive||inactive?1:.70);
      if(!inactive && m.attacksRemaining>0&&m.frozenThroughTurn===undefined)score+=m.attack*w.initiative;
    }
    if(p.weapon)score+=persistentAttack(p.weapon)*(.75+p.weapon.durability*.64)*w.weapon;
    score+=p.hand.length*w.hand+p.secrets.length*w.secret+p.maxMana*w.mana-p.pendingOverload*w.overload-p.fatigue*w.fatigue;
    if(own)for(const h of p.hand)if(!h.instanceId.startsWith('__bot_')){
      const c=s.catalog[h.cardId];if(c)score+=w.handQuality*(Math.min(5,c.cost)*.22+(c.kind==='minion'?Math.min(5,c.attack+c.health)*.16:c.kind==='spell'?1:0));
    }
    return score;
  };
  const own=s.players[actor],enemy=s.players[(1-actor) as PlayerId];
  const threat=(p:Player,against:Player)=>{
    const guard=p.board.filter(m=>m.keywords?.includes('taunt')&&!m.keywords?.includes('stealth')).reduce((n,m)=>n+m.health+(m.keywords?.includes('divineShield')?2:0),0);
    const temporaryHeroAttack = openingSearch?.discountSpentHeroPressure && against.heroAttacksRemaining === 0 ? 0 : against.heroAttack ?? 0;
    const raw=against.board.reduce((n,m)=>{const c=s.catalog[m.cardId];return n+(m.frozenThroughTurn===undefined&&!(c?.kind==='minion'&&c.noAttack&&!m.silenced)?persistentAttack(m)*(m.keywords?.includes('windfury')?2:1):0);},0)+(against.weapon?persistentAttack(against.weapon):0)+temporaryHeroAttack;
    const pressure=Math.max(0,raw-guard),hp=p.health+p.armor;
    return (Math.max(0,pressure-hp*.5)*1.15+Math.max(0,pressure-hp+1)*2.8)*w.pressure;
  };
  return side(own,true)-side(enemy,false)+threat(enemy,own)-threat(own,enemy)+w.face*(30-enemy.health)+w.trade*(own.board.length-enemy.board.length);
}
function overloadDevelopmentPenalty(
  state: GameState, actor: PlayerId, weights: Readonly<BotWeights>, known: ReadonlySet<string>,
): number {
  const own = state.players[actor];
  if (state.phase !== 'playing' || state.activePlayer !== actor || state.turn > 12
      || own.pendingOverload <= 0 || own.board.length >= 7) return 0;
  const fullMana = Math.min(10, own.maxMana + 1);
  const usableMana = Math.max(0, fullMana - own.pendingOverload);
  const boards: [Player['board'], Player['board']] = [state.players[0].board, state.players[1].board];
  const context = {handCount: own.hand.length, health: own.health, maxHealth: own.maxHealth,
    reservedCosts: own.reservedCosts, deployments: own.deployments, turn: state.turn + 2};
  let full = 0;
  let locked = 0;
  for (const entry of own.hand) {
    if (!known.has(entry.instanceId)) continue;
    const card = state.catalog[entry.cardId];
    if (card?.kind !== 'minion' || card.noAttack) continue;
    const attack = card.attack + (entry.handAttack ?? 0);
    if (attack <= 0) continue;
    const cost = currentCost(card, state.catalog, actor, boards, own.weapon, entry.costDiscount, false, 0, context);
    if (cost > fullMana) continue;
    const value = attack * weights.attack + (card.health + (entry.handHealth ?? 0)) * weights.durability;
    full = Math.max(full, value);
    if (cost <= usableMana) locked = Math.max(locked, value);
  }
  return Math.min(weights.overload, .25 * (full - locked));
}
// A reserved slot has already been paid for. Discount the known body because
// it only arrives after another turn, and ignore pending effects without a slot.
function scheduledBoardValue(state:GameState,actor:PlayerId,weights:Readonly<BotWeights>):number {
  let value=0;
  for (const reservation of state.pirateReservations??[]) {
    if (reservation.owner!==actor || reservation.timing!=='start') continue;
    const discount=.65**Math.max(1,Math.ceil((reservation.turn-state.turn)/2));
    for (const slot of reservation.slots??[]) {
      const card=state.catalog[slot.cardId];
      if (card?.kind==='minion') value+=discount*(weights.body+card.attack*weights.attack+card.health*weights.durability);
    }
  }
  return value;
}
// Discount exposed attackers and use an explicit finishing clock for Aggro.
// Hand reach only includes known, affordable, unconditional face damage.
function damageRace(state: GameState, actor: PlayerId, known: ReadonlySet<string>): number {
  if (state.phase !== 'playing') return 0;
  const own = state.players[actor], enemy = state.players[(1-actor) as PlayerId];
  const describe = (player: Player, side: PlayerId) => {
    const nextTurn = state.turn + (side === state.activePlayer ? 2 : 1);
    let attack = 0, durability = 0, guard = 0, spellDamage = 0;
    for (const minion of player.board) {
      const card = state.catalog[minion.cardId];
      const keys = minion.keywords;
      if (keys?.includes('taunt') && !keys.includes('stealth')) {
        guard += minion.health + (keys.includes('divineShield') ? 2 : 0);
      }
      if (card?.kind === 'minion' && !minion.silenced) spellDamage += card.spellDamage ?? 0;
      if ((minion.frozenThroughTurn ?? 0) >= nextTurn || (minion.attackBlockedThrough ?? 0) >= nextTurn
          || (card?.kind === 'minion' && card.noAttack && !minion.silenced)) continue;
      attack += Math.max(0, minion.attack - (minion.temporaryAttack ?? 0)) * (keys?.includes('windfury') ? 2 : 1);
      durability += minion.attack > 0 ? minion.health + (keys?.includes('divineShield') ? 2 : 0) : 0;
    }
    const weapon = (player.heroFrozenThroughTurn ?? 0) >= nextTurn ? 0
      : Math.max(0, (player.weapon?.attack ?? 0) - (player.weapon?.temporaryAttack ?? 0));
    return {attack, durability, guard, spellDamage, weapon};
  };
  const ours = describe(own, actor), theirs = describe(enemy, (1-actor) as PlayerId);
  const mana = Math.max(0, Math.min(10, own.maxMana + 1) - own.pendingOverload);
  let reach = 0;
  for (const item of own.hand) {
    if (!known.has(item.instanceId)) continue;
    const card = state.catalog[item.cardId];
    if (card?.kind !== 'spell' || card.cost - (item.costDiscount ?? 0) > mana) continue;
    const canTargetFace = card.targetRule === 'enemyCharacter' || card.targetRule === 'anyCharacter' || card.targetRule === 'anyHero';
    for (const effect of card.effects ?? []) {
      if (effect.kind !== 'damage' || effect.condition || effect.per || effect.amountMax !== undefined) continue;
      if (effect.target === 'enemyHero' || (effect.target === 'chosen' && canTargetFace)) {
        reach = Math.max(reach, effect.amount + ours.spellDamage);
      }
    }
  }
  const power = getHeroPower(own);
  const effect = power.effects[0];
  if (!own.heroPowerDisabled && power.cost <= mana && power.effects.length === 1
      && effect?.kind === 'damage' && !effect.condition
      && (effect.target === 'enemyHero' || (effect.target === 'chosen' && power.targetRule === 'anyCharacter'))) {
    reach = Math.max(reach, effect.amount);
  }
  const ownHealth = own.health + own.armor, enemyHealth = enemy.health + enemy.armor;
  const enemyPressure = Math.max(0, theirs.attack + theirs.weapon - ours.guard);
  const expectedSurvival = 1 - .65 * Math.min(1, enemyPressure / Math.max(1, ours.durability));
  const sustained = ours.attack * expectedSurvival + ours.weapon * (own.weapon?.durability === 1 ? .5 : 1);
  const progress = Math.max(0, (2 * sustained - theirs.guard + .75 * reach) / Math.max(1, enemyHealth));
  const risk = Math.min(1, enemyPressure / Math.max(1, ownHealth));
  return 10 * Math.min(1.15, progress) * (1 - risk);
}
type SearchNode={state:GameState;first:Action;value:number;bonus:number;rank:number;path?:Action[]};
function stateKey(s:GameState):string{
  return JSON.stringify([s.phase,s.activePlayer,s.winner,s.players.map(p=>[p.health,p.armor,p.mana,p.heroAttack,p.heroAttacksRemaining,p.heroPowerUsed,p.pendingOverload,p.cardsPlayedThisTurn,p.weapon,p.hand.map(h=>[h.cardId,h.costDiscount??0,h.startDeckOwner,h.handAttack,h.handHealth,h.handKeywords,h.noPartRecursion]).sort(),p.secrets.map(h=>h.cardId).sort(),p.board.map(m=>[m.cardId,m.attack,m.health,m.maxHealth,m.attacksRemaining,m.frozenThroughTurn,m.silenced,[...m.keywords??[]].sort()]),p.deck.length,p.lastElementalPlayTurn,p.elementalStreak,p.heroAttackedMinionThisTurn,p.spellsPlayedThisTurn,p.collectibleDeaths,p.undeadDiedOwnTurn,p.undeadDiedOpponentTurn,p.partsPlayedThisTurn,p.partIdsThisTurn,p.partIdsUsed,p.reservedCosts,p.deployments])]);
}
function stateKeyV2(s:GameState):string{
  const cardKey=({instanceId:_,...card}:CardInstance)=>card;
  return JSON.stringify([s.phase,s.activePlayer,s.winner,s.rng,s.pendingChoice?.cards.map(cardKey),s.players.map(({hand,deck,secrets,board,...publicState})=>[publicState,hand.map(cardKey),deck.map(cardKey),secrets.map(cardKey),board.map(({instanceId,...rest})=>rest)])]);
}
function optimizedOptions(s:GameState,actor:PlayerId,exactOpeningFilter=false):Action[]{
  const own=s.players[actor],enemy=s.players[(1-actor) as PlayerId];
  const taunts=new Set(enemy.board.filter(m=>m.keywords?.includes('taunt')&&!m.keywords?.includes('stealth')&&(!exactOpeningFilter||!m.immuneThisTurn)).map(m=>m.instanceId));
  const immune = exactOpeningFilter ? new Set(enemy.board.filter(m=>m.immuneThisTurn).map(m=>m.instanceId)) : null;
  const seen=new Set<string>();
  return options(s,actor,true).filter(a=>{
    if(immune&&(a.type==='attack'||a.type==='heroAttack')
        &&(a.target.kind==='minion'?immune.has(a.target.instanceId):enemy.heroImmuneThisTurn))return false;
    if((a.type==='attack'||a.type==='heroAttack')&&taunts.size>0&&(a.target.kind!=='minion'||!taunts.has(a.target.instanceId)))return false;
    if(a.type==='playCard'){
      const h=own.hand.find(x=>x.instanceId===a.instanceId);if(!h)return false;
      const {instanceId,...cardState}=h;
      const key=JSON.stringify(exactOpeningFilter?[cardState,a.position,a.choice,a.target,a.secondTarget]
        :[h.cardId,h.costDiscount,a.position,a.choice,a.target,a.secondTarget]);
      if(seen.has(key))return false;seen.add(key);
    }
    return true;
  });
}
function actionBonus(s:GameState,a:Action,actor:PlayerId):number{
  if(a.type==='playCard'){
    const card=s.catalog[s.players[actor].hand.find(h=>h.instanceId===a.instanceId)?.cardId??''];
    return card?.kind==='minion' ? .10 : card?.kind==='coin' ? -.12 : 0;
  }
  return a.type==='heroPower' ? .06 : 0;
}

function* alternateDevelopmentAndCombat(actions: Action[]): Generator<Action> {
  const development = actions.filter(action => action.type !== 'attack' && action.type !== 'heroAttack');
  const combat = actions.filter(action => action.type === 'attack' || action.type === 'heroAttack');
  for (let index = 0; index < Math.max(development.length, combat.length); index++) {
    if (development[index]) yield development[index];
    if (combat[index]) yield combat[index];
  }
}
function legalResult(s:GameState,actor:PlayerId,a:Action,apply=applyAction):GameState|null{
  try{return apply(s,actor,a);}catch(e){if(e instanceof RuleError)return null;throw e;}
}
// All callers use the managed, deeply immutable battle catalog produced by
// imagined(). Cache only deterministic practice-card IDs, never sampled hands,
// RNG, game state or private opponent information.
const sampleDeckCache=new WeakMap<Catalog,Map<string,readonly string[]>>();
function sampledDeckCards(catalog:Catalog,heroClass:HeroClass,pool?:readonly string[]):readonly string[]{
  let byClass=sampleDeckCache.get(catalog);
  if(!byClass){byClass=new Map();sampleDeckCache.set(catalog,byClass);}
  const key=pool?`${heroClass}:${pool.join(',')}`:heroClass;
  const existing=byClass.get(key);
  if(existing)return existing;
  const eligible=pool?Object.fromEntries(pool.map(id=>[id,catalog[id]])):catalog;
  const cards=Object.freeze(practiceDeck(eligible,heroClass).cards);
  byClass.set(key,cards);
  return cards;
}
/** Sample a plausible opponent hand from its public class only. No actual
 * enemy hand/deck/secret or server random state can enter this function. */
function sampleOpponent(s:GameState,actor:PlayerId,salt:number,pairedRevision=s.revision,shareProjection=false):GameState{
  const {catalog,...dynamic}=s,enemy=(1-actor) as PlayerId;
  const n:GameState=shareProjection ? {...s,players:[...s.players]} : {...structuredClone(dynamic),catalog};
  // Sampling replaces just the opponent's zones. Applying a move copies the position.
  if (shareProjection) n.players[enemy]={...n.players[enemy]};
  const p=n.players[enemy];
  const deck=sampledDeckCards(catalog,p.heroClass,p.generationPool);let seed=(Math.imul(pairedRevision+1,2654435761)^salt)>>>0;
  const pick=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return deck[seed%deck.length];};
  p.hand=p.hand.map(h=>h.instanceId.startsWith('__bot_')?{...h,cardId:pick()}:h);
  p.deck=p.deck.map(h=>({...h,cardId:pick()}));return n;
}
function enemyResponse(s:GameState,actor:PlayerId,w:Readonly<BotWeights>,limit:number,salt:number,expired:()=>boolean,adaptive=false,pairedRevision?:number,apply=applyAction,shareProjection=false):number{
  if(s.phase==='finished'||s.pendingChoice||expired())return 0;
  let n=sampleOpponent(s,actor,salt,pairedRevision,shareProjection);const enemy=(1-actor) as PlayerId;
  // Experimental policy 3 compares passing with already-ended candidates
  // without attempting a second endTurn (which would incorrectly imply zero risk).
  if(pairedRevision===undefined||n.activePlayer===actor){const turn=legalResult(n,actor,{type:'endTurn'},apply);if(!turn)return 0;n=turn;}
  const before=weightedValue(n,actor,w,adaptive);
  let used=0;
  // A bounded adversarial rollout. It considers weapons, direct damage,
  // trades, removal and minion development, not just face pressure.
  for(let depth=0;depth<3&&!expired()&&n.phase==='playing'&&used<limit;depth++){
    const candidate=adaptive?optimizedOptions(n,enemy):options(n,enemy,true);let best:GameState|undefined,bestValue=weightedValue(n,actor,w,adaptive);
    for(const a of candidate){if(used++>=limit||expired())break;const r=legalResult(n,enemy,a,apply);if(!r)continue;const v=weightedValue(r,actor,w,adaptive);if(v<bestValue-.03){bestValue=v;best=r;}}
    if(!best)break;n=best;
    if(n.phase==='finished'&&n.winner===enemy)return -100000;
  }
  return Math.min(0,weightedValue(n,actor,w,adaptive)-before);
}
function confirmsLethal(s:GameState,actor:PlayerId,path:Action[],secretCount:number,expired:()=>boolean):boolean{
  if(secretCount>0)return false;
  for(const salt of [0x7f4a1,0x32905,0x7dcaf2]){
    if(expired())return false;
    let n={...s,rng:(s.rng^salt)>>>0};
    for(const a of path){const r=legalResult(n,actor,a);if(!r)return false;n=r;}
    if(n.phase!=='finished'||n.winner!==actor)return false;
  }
  return true;
}
function visibleSecretRisk(s:GameState,actor:PlayerId,path:Action[],count:number,salt:number,w:Readonly<BotWeights>,expected:number):number{
  const enemy=(1-actor) as PlayerId,cls=s.players[enemy].heroClass;
  const pool=Object.values(s.catalog).filter(c=>c.kind==='secret'&&c.class===cls&&c.collectible!==false);
  if(!count||!pool.length)return 0;
  const {catalog,...dynamic}=s;let n={...structuredClone(dynamic),catalog} as GameState,seed=(s.revision^salt)>>>0;
  const available=[...pool];
  for(let i=0;i<Math.min(count,available.length);i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const card=available.splice(seed%available.length,1)[0];n.players[enemy].secrets.push({instanceId:'__bot_secret_'+i,cardId:card.id});}
  for(const action of path){const after=legalResult(n,actor,action);if(!after)break;n=after;if(n.phase==='finished')break;}
  // A guessed secret is uncertain, but estimated losses are relevant. A
  // speculative successful lethal is not an unlimited positive score.
  const actual=weightedValue(n,actor,w,true)+count*w.secret;
  return Math.max(-24,Math.min(0,actual-expected));
}
function minionTradePriority(state:GameState, actor:PlayerId, action:Action):number{
  if(action.type!=='attack'||action.target.kind!=='minion')return 0;
  const targetId=action.target.instanceId;
  const attacker=state.players[actor].board.find(minion=>minion.instanceId===action.attackerId);
  const target=state.players[(1-actor) as PlayerId].board.find(minion=>minion.instanceId===targetId);
  if(!attacker||!target)return 0;
  const destroys=!target.keywords?.includes('divineShield')&&attacker.attack>=target.health;
  const losesAttacker=!attacker.keywords?.includes('divineShield')&&target.attack>=attacker.health;
  return (destroys?target.attack+target.health:Math.min(attacker.attack,target.health)*.25)
    -(losesAttacker?attacker.attack+attacker.health:0);
}

function orderedPublicAttacks(state: GameState, actor: PlayerId) {
  const enemy = (1 - actor) as PlayerId;
  const victim = state.players[actor];
  const attacker = state.players[enemy];
  const priority = (action: Extract<Action, {type:'attack'|'heroAttack'}>) => {
    if (action.target.kind !== 'hero') return minionTradePriority(state, enemy, action);
    const amount = action.type === 'attack'
      ? (attacker.board.find(minion => minion.instanceId === action.attackerId)?.attack ?? 0)
      : attacker.heroAttack + (attacker.weapon?.attack ?? 0);
    return amount >= victim.health + victim.armor ? 1000 : amount * .25;
  };
  const attacks = optimizedOptions(state, enemy, true)
    .filter(action => action.type === 'attack' || action.type === 'heroAttack');
  return attacks.map(action => ({action, priority:priority(action)}))
    .sort((a, b) => b.priority - a.priority);
}

function heroCombatPower(player: Player) {
  const power = getHeroPower(player);
  const damage = power.effects.some(effect => effect.kind === 'damage' && effect.target === 'chosen');
  const attack = power.effects.some(effect => effect.kind === 'heroAttack' || effect.kind === 'equip');
  return damage || attack ? {power, damage, attack} : undefined;
}

function visibleHeroCombatLoss(
  state: GameState, actor: PlayerId, value: (position: GameState) => number, before: number,
  apply: typeof applyAction, expired: () => boolean,
): number {
  const enemy = (1 - actor) as PlayerId;
  const player = state.players[enemy];
  const forecast = heroCombatPower(player);
  if (!forecast || !state.players[actor].board.length || player.mana < forecast.power.cost) return 0;
  const isFriendlyUnit = (target: Extract<Action, {type:'heroPower'}>['target']) => target?.kind === 'minion'
    && state.players[actor].board.some(minion => minion.instanceId === target.instanceId);
  let lowest = before;
  for (const action of candidates(state, enemy)) {
    if (action.type !== 'heroPower' || !(forecast.attack || (forecast.damage && isFriendlyUnit(action.target)))) continue;
    if (expired()) return 0;
    const after = legalResult(state, enemy, action, apply);
    if (!after || after.rng !== state.rng) continue;
    if (forecast.damage) lowest = Math.min(lowest, value(after));
    if (!forecast.attack || after.phase !== 'playing' || after.pendingChoice) continue;
    for (const strike of candidates(after, enemy)) {
      if (strike.type !== 'heroAttack' || !isFriendlyUnit(strike.target)) continue;
      if (expired()) return 0;
      const struck = legalResult(after, enemy, strike, apply);
      if (struck && struck.rng === after.rng) lowest = Math.min(lowest, value(struck));
    }
  }
  // Spending mana on a power competes with the opponent's unrevealed cards.
  return Math.min(1, (forecast.power.cost + 2) / player.mana) * (before - lowest);
}

function visibleCombatLoss(
  position: GameState, actor: PlayerId, value: (position: GameState) => number,
  apply: typeof applyAction, expired: () => boolean, expanded = false, includeHeroPower = false,
): number {
  if (position.phase !== 'playing' || position.pendingChoice || expired()) return 0;
  const enemy = (1 - actor) as PlayerId;
  let reply = legalResult(position, actor, {type:'endTurn'}, apply);
  if (!reply || reply.pendingChoice) return 0;
  if (reply.phase === 'finished') return reply.winner === enemy ? 26 : 0;
  const before = value(reply);
  const powerLoss = includeHeroPower ? visibleHeroCombatLoss(reply, actor, value, before, apply, expired) : 0;
  let lowest = before;
  if (expanded) {
    let frontier = [reply];
    for (const width of [7, 4, 3, 2]) {
      const next: {state:GameState; score:number}[] = [];
      for (const state of frontier) for (const {action} of orderedPublicAttacks(state,actor).slice(0,width)) {
        if (expired()) return 0;
        const after = legalResult(state,enemy,action,apply);
        if (!after || after.rng !== state.rng) continue;
        const score = value(after);
        lowest = Math.min(lowest,score);
        if (after.phase==='finished' && after.winner===enemy) return 26;
        if (after.phase==='playing' && !after.pendingChoice) next.push({state:after,score});
      }
      if (!next.length) break;
      next.sort((a,b)=>a.score-b.score);
      const seen = new Set<string>();
      frontier = [];
      for (const node of next) {
        const key = stateKeyV2(node.state);
        if (seen.has(key)) continue;
        seen.add(key);
        frontier.push(node.state);
        if (frontier.length === 2) break;
      }
    }
    return Math.min(26,Math.max(before-lowest,powerLoss));
  }
  for (const limit of [7, 5]) {
    const state = reply;
    let next: GameState | undefined;
    for (const {action} of orderedPublicAttacks(state,actor).slice(0, limit)) {
      if (expired()) break;
      const after = legalResult(state, enemy, action, apply);
      if (!after) continue;
      const score = value(after);
      if (score < lowest - .03) {lowest = score; next = after;}
    }
    if (!next || next.phase !== 'playing' || next.pendingChoice) break;
    reply = next;
  }
  return Math.min(26, Math.max(before - lowest, powerLoss));
}

function directPowerDamage(player: Player): number {
  const {cost, effects} = getHeroPower(player);
  const effect = effects[0];
  return !player.heroPowerUsed && !player.heroPowerDisabled && player.mana >= cost && effects.length === 1
    && effect?.kind === 'damage' && (effect.target === 'chosen' || effect.target === 'enemyHero') ? effect.amount : 0;
}

/** Search only visible attacks and, when requested, a public direct-damage power. */
function attackLethal(position: GameState, actor: PlayerId, expired: () => boolean, powers = false): Action | undefined {
  const enemy = (1 - actor) as PlayerId;
  let remaining = 48;
  const seen = new Set<string>();
  const visit = (state: GameState, depth: number): Action[] | undefined => {
    if (depth === 0 || remaining === 0 || expired()) return;
    const own = state.players[actor];
    const target = state.players[enemy];
    const hero = own.heroFrozenThroughTurn === undefined
      ? own.heroAttacksRemaining * (own.heroAttack + (own.weapon?.attack ?? 0)) : 0;
    const minions = own.board.reduce((sum, minion) => sum + (minion.frozenThroughTurn === undefined
      ? minion.attacksRemaining * minion.attack : 0), 0);
    const powerDamage = powers ? directPowerDamage(own) : 0;
    if (hero + minions + powerDamage < target.health + target.armor) return;
    const key = stateKeyV2(state);
    if (seen.has(key)) return;
    seen.add(key);
    const attacks = optimizedOptions(state, actor, true)
      .filter(action => action.type === 'attack' || action.type === 'heroAttack' || (powerDamage > 0 && action.type === 'heroPower'))
      .map(action => ({action, priority:'target' in action && action.target?.kind === 'hero'
        || action.type === 'heroPower' && !action.target ? 1000 : minionTradePriority(state, actor, action)}))
      .sort((a,b) => b.priority - a.priority);
    for (const {action} of attacks) {
      if (remaining === 0 || expired()) break;
      remaining--;
      const after = legalResult(state, actor, action, applyProjectedAction);
      if (!after || after.rng !== state.rng) continue;
      if (after.phase === 'finished' && after.winner === actor) return [action];
      if (after.phase === 'playing' && after.activePlayer === actor && !after.pendingChoice) {
        const followup = visit(after, depth - 1);
        if (followup) return [action, ...followup];
      }
    }
  };
  return visit(position, 8)?.[0];
}

function knownWeaponLethal(position: GameState, actor: PlayerId, starts: readonly Action[], expired: () => boolean): Action | undefined {
  const enemy = (1 - actor) as PlayerId;
  const own = position.players[actor];
  const opponent = position.players[enemy];
  if (own.heroFrozenThroughTurn !== undefined || opponent.heroImmuneThisTurn
      || opponent.board.some(minion => minion.keywords?.includes('taunt') && !minion.keywords.includes('stealth'))) return;

  const targetsHero = (action: Action): action is Extract<Action, {type:'attack'|'heroAttack'}> =>
    (action.type === 'attack' || action.type === 'heroAttack') && action.target.kind === 'hero';
  const faceAttackerIds = new Set(starts.filter(targetsHero).flatMap(action => action.type === 'attack' ? [action.attackerId] : []));
  const minionDamage = own.board.reduce((sum, minion) => sum
    + (faceAttackerIds.has(minion.instanceId) ? minion.attack * minion.attacksRemaining : 0), 0);
  const missing = opponent.health + opponent.armor - minionDamage;
  if (missing <= 0) return;

  const equips = starts.filter(action => {
    if (action.type !== 'playCard' || own.heroAttacksMadeThisTurn && own.heroAttacksMadeThisTurn >= 2) return false;
    const instance = own.hand.find(card => card.instanceId === action.instanceId);
    const weapon = instance && position.catalog[instance.cardId];
    if (weapon?.kind !== 'weapon') return false;
    const swings = Math.min(weapon.durability, (weapon.windfury ? 2 : 1) - (own.heroAttacksMadeThisTurn ?? 0));
    return (weapon.attack + own.heroAttack) * swings >= missing;
  });
  const alreadyEquipped = !!own.weapon
    && (own.weapon.attack + own.heroAttack) * Math.min(own.weapon.durability, own.heroAttacksRemaining) >= missing;
  let remaining = 18;
  const sameKnownZones = (before: GameState, after: GameState, played: number): boolean =>
    after.rng === before.rng
    && before.players[actor].deck.length === after.players[actor].deck.length
    && before.players[enemy].deck.length === after.players[enemy].deck.length
    && before.players[enemy].hand.length === after.players[enemy].hand.length
    && before.players[actor].hand.length - played === after.players[actor].hand.length;
  const tryLine = (equip?: Action): Action | undefined => {
    let state = position;
    let first = equip;
    let attackWithHero = false;
    if (equip) {
      remaining--;
      const equipped = legalResult(state, actor, equip, applyProjectedAction);
      if (!equipped || !sameKnownZones(state,equipped,1) || equipped.phase !== 'playing' || equipped.pendingChoice) return;
      state = equipped;
    }
    while (remaining > 0 && !expired()) {
      const attacks = optimizedOptions(state, actor, true).filter(targetsHero);
      const action = attacks.find(attack => attack.type === 'attack') ?? attacks[0];
      if (!action) return;
      remaining--;
      const next = legalResult(state, actor, action, applyProjectedAction);
      if (!next || !sameKnownZones(state,next,0)) return;
      first ??= action;
      if (action.type === 'heroAttack') attackWithHero = true;
      if (next.phase === 'finished') return attackWithHero && next.winner === actor ? first : undefined;
      if (next.pendingChoice || next.activePlayer !== actor) return;
      state = next;
    }
  };

  if (alreadyEquipped) {
    const first = tryLine();
    if (first) return first;
  }
  for (const equip of equips) {
    if (remaining === 0 || expired()) break;
    const first = tryLine(equip);
    if (first) return first;
  }
}

function visibleCounterLethal(position: GameState, actor: PlayerId, expired: () => boolean): boolean {
  const enemy = (1 - actor) as PlayerId;
  if (position.phase === 'finished') return position.winner === enemy;
  if (position.pendingChoice || expired()) return false;
  const threat = position.players[enemy];
  const own = position.players[actor];
  const combat = threat.board.reduce((sum,minion) => sum + minion.attack * (minion.keywords?.includes('windfury') ? 2 : 1), 0)
    + 2 * (threat.weapon?.attack ?? 0);
  if (combat + 3 < own.health + own.armor) return false;
  const reply = position.activePlayer === actor ? legalResult(position, actor, {type:'endTurn'}, applyProjectedAction) : position;
  if (!reply || reply.rng !== position.rng || reply.pendingChoice) return false;
  if (reply.phase === 'finished') return reply.winner === enemy;
  return !!attackLethal(reply, enemy, expired, true);
}

function valueWithProjectedBoards(position: GameState, projection: GameState, value: (state: GameState) => number): number {
  const boards: GameState['players'] = [
    {...position.players[0], board:projection.players[0].board},
    {...position.players[1], board:projection.players[1].board},
  ];
  return value({...position, players:boards});
}

function developmentDeniedByClear(
  reply: GameState, cleared: GameState, enemy: PlayerId, value: (state: GameState) => number,
  apply: typeof applyAction, expired: () => boolean, includeSecondBody = false,
): number {
  const opponent = reply.players[enemy];
  const placeholder = opponent.hand.find(card => card.instanceId.startsWith('__bot_'));
  if (!placeholder || opponent.mana < 1 || opponent.board.length >= 7 || expired()) return 0;

  // Use affordable ordinary bodies from the public class pool, independently
  // of the true hand. The opening curve option can project a legal pair.
  const mana = Math.min(3, opponent.mana);
  const exemplars = sampledDeckCards(reply.catalog, opponent.heroClass, opponent.generationPool).flatMap(id => {
    const card = reply.catalog[id];
    return card.kind === 'minion' && card.cost > 0 && card.cost <= mana && card.attack > 0 && !card.noAttack
      && !card.battlecry?.length && !card.deathrattle?.length && !card.choices?.length
      && !card.keywords?.some(keyword => keyword === 'charge' || keyword === 'rush') ? [card] : [];
  }).sort((a,b) => b.cost - a.cost);
  if (!exemplars.length) return 0;
  const projected = new Map([[placeholder.instanceId, exemplars[0].id]]);
  if (includeSecondBody && opponent.board.length <= 5) {
    const secondSlot = opponent.hand.find(card => card !== placeholder && card.instanceId.startsWith('__bot_'));
    if (secondSlot) {
      for (const [index, first] of exemplars.entries()) {
        const second = exemplars.slice(index + 1).find(card => card.cost + first.cost <= mana);
        if (!second) continue;
        projected.set(placeholder.instanceId, first.id);
        projected.set(secondSlot.instanceId, second.id);
        break;
      }
    }
  }
  const players = [...reply.players] as GameState['players'];
  players[enemy] = {...opponent, hand:opponent.hand.map(card => {
    const cardId = projected.get(card.instanceId);
    return cardId ? {...card, cardId} : card;
  })};
  let deployed = {...reply, players};
  for (const instanceId of projected.keys()) {
    const move = optimizedOptions(deployed, enemy, true).find(action =>
      action.type === 'playCard' && action.instanceId === instanceId);
    const next = move && legalResult(deployed, enemy, move, apply);
    if (!next || next.phase !== 'playing' || next.pendingChoice || next.rng !== reply.rng || expired()) return 0;
    deployed = next;
  }
  const deployedThenCleared = legalResult(deployed, enemy, {type:'endTurn'}, apply);
  if (!deployedThenCleared || deployedThenCleared.phase !== 'playing' || deployedThenCleared.pendingChoice
      || deployedThenCleared.rng !== cleared.rng) return 0;

  const boardGain = value(reply) - valueWithProjectedBoards(reply, deployed, value);
  const remainingGain = value(cleared) - valueWithProjectedBoards(cleared, deployedThenCleared, value);
  const denied = Math.max(0, boardGain - remainingGain);
  // The pair is already bounded by two hand slots and three mana.
  return .50 * (projected.size === 2 ? denied : Math.min(4, denied));
}

function forecastStartOfTurnClear(
  position: GameState, actor: PlayerId, value: (state: GameState) => number,
  apply: typeof applyAction, expired: () => boolean,
  accountForDevelopment?: NonNullable<BotOptions['openingSearch']>['valueDevelopmentDeniedByClear'],
): number {
  if (position.phase !== 'playing' || position.activePlayer !== actor || position.pendingChoice || expired()) return 0;
  const enemy = (1 - actor) as PlayerId;
  const sources = (state: GameState, owner: PlayerId) => state.players[owner].board.filter(minion => {
    const card = state.catalog[minion.cardId];
    return !minion.silenced && card?.kind === 'minion' && card.startTurn?.some(effect =>
      effect.kind === 'destroy' && effect.target === 'allMinions' && !effect.condition);
  });
  const enemyClears = sources(position, enemy).length > 0;
  if (!enemyClears && !sources(position, actor).length) return 0;
  let after = legalResult(position, actor, {type:'endTurn'}, apply);
  if (after?.phase !== 'playing' || after.rng !== position.rng || after.pendingChoice) return 0;
  let discount = 1;
  let deniedDevelopment = 0;
  if (!enemyClears) {
    const ownSources = sources(after, actor);
    if (!ownSources.length || expired()) return 0;
    const opponent = after.players[enemy];
    const visibleDamage = opponent.board.reduce((total, unit) => total + unit.attack * unit.attacksRemaining,
      opponent.heroAttacksRemaining * (opponent.heroAttack + (opponent.weapon?.attack ?? 0)) + directPowerDamage(opponent));
    discount = ownSources.some(unit => unit.health > visibleDamage) ? .70 : .35;
    const reply = after;
    after = legalResult(reply, enemy, {type:'endTurn'}, apply);
    if (after?.phase !== 'playing' || after.rng !== position.rng || after.pendingChoice) return 0;
    const includeSecondBody = accountForDevelopment === 'early-empty-curve';
    const earlyEmptyBoard = (accountForDevelopment === 'early-empty' || includeSecondBody) && position.turn <= 4
      && opponent.board.length === 0 && reply.players[actor].board.length <= ownSources.length + 1;
    if (accountForDevelopment === true || earlyEmptyBoard) {
      deniedDevelopment = developmentDeniedByClear(reply, after, enemy, value, apply, expired, includeSecondBody);
    }
  }
  return discount * (valueWithProjectedBoards(position, after, value) - value(position) + deniedDevelopment);
}

// Evaluate an otherwise unused mana opportunity using only public combat and
// one hypothetical class-appropriate minion. Retain an explicit no-hit share
// and count the spent hand card whether or not the secret activates.
function forecastPassSecret(position:GameState, actor:PlayerId, roots:Action[], w:Readonly<BotWeights>,
  value:(s:GameState)=>number, apply:typeof applyAction, expired:()=>boolean):Action|undefined {
  const own = position.players[actor], enemy = (1-actor) as PlayerId;
  const end:Action = {type:'endTurn'};
  const secrets = roots.flatMap(action => {
    if (action.type!=='playCard') return [];
    const card = position.catalog[own.hand.find(entry=>entry.instanceId===action.instanceId)?.cardId??''];
    return card?.kind==='secret' ? [{action,card}] : [];
  });
  if (!secrets.length || expired()) return;
  const pass = legalResult(position,actor,end,apply);
  if (!pass || pass.phase!=='playing' || pass.rng!==position.rng || pass.pendingChoice) return;
  const publicAttack = optimizedOptions(pass,enemy,true).filter(action=>action.type==='attack'||action.type==='heroAttack');
  publicAttack.sort((a,b)=>minionTradePriority(pass,enemy,b)-minionTradePriority(pass,enemy,a));
  const attacks = publicAttack.slice(0,12).flatMap(action=>{
    if (expired()) return [];
    const result = legalResult(pass,enemy,action,apply);
    return result && result.rng===pass.rng ? [{action,value:value(result)}] : [];
  }).sort((a,b)=>a.value-b.value).slice(0,3);

  const target = pass.players[enemy];
  const placeholder = target.hand.find(entry=>entry.instanceId.startsWith('__bot_'));
  let exemplar: string | undefined;
  if (secrets.some(({card})=>card.trigger==='enemyPlayMinion') && placeholder && target.board.length<7) {
    const goal=Math.min(4,target.mana);
    const options=sampledDeckCards(pass.catalog,target.heroClass,target.generationPool).flatMap(id=>{
      const card=pass.catalog[id];
      return card.kind==='minion' && !card.battlecry && !card.choices && card.cost>=2 && card.cost<=target.mana ? [card] : [];
    }).sort((a,b)=>Math.abs(a.cost-goal)-Math.abs(b.cost-goal));
    exemplar=options[0]?.id;
  }
  const withExemplar = (state:GameState) => {
    const players = [...state.players] as GameState['players'];
    players[enemy]={...players[enemy],hand:players[enemy].hand.map(card=>
      card.instanceId===placeholder?.instanceId ? {...card,cardId:exemplar!} : card)};
    return {...state,players};
  };
  const exemplarPass = exemplar ? withExemplar(pass) : undefined;
  const deployment = exemplarPass && optimizedOptions(exemplarPass,enemy,true).find(action=>
    action.type==='playCard'&&action.instanceId===placeholder?.instanceId);
  const deployed = exemplarPass&&deployment ? legalResult(exemplarPass,enemy,deployment,apply) : undefined;
  const minionReply = deployed && deployed.rng===pass.rng && deployment ? [{action:deployment,value:value(deployed)}] : [];
  const passValue = value(pass);
  let best:Action|undefined, bestScore=.15;
  for (const {action,card} of secrets) {
    if (expired()) break;
    const scenarios = card.trigger==='enemyPlayMinion' ? minionReply : attacks;
    if (!scenarios.length) continue;
    const played = legalResult(position,actor,action,apply);
    const reply = played && played.rng===position.rng ? legalResult(played,actor,end,apply) : undefined;
    if (!reply || reply.phase!=='playing' || reply.rng!==pass.rng || reply.pendingChoice) continue;
    const compareValue = (state:GameState) => value(state) - (state.players[actor].secrets.some(secret=>secret.cardId===card.id)?w.secret:0);
    const idleScore = compareValue(reply)-passValue;
    const from = card.trigger==='enemyPlayMinion' ? withExemplar(reply) : reply;
    const expected = scenarios.reduce((score,scenario)=>{
      const result=legalResult(from,enemy,scenario.action,apply);
      const swing=result&&result.rng===from.rng ? compareValue(result)-scenario.value : idleScore;
      return score + Math.max(-12,Math.min(12,swing));
    },0)/scenarios.length;
    const likelihood = card.trigger==='enemyPlayMinion' ? .55 : .75;
    const score = likelihood*expected + (1-likelihood)*idleScore;
    if (score>bestScore) {bestScore=score;best=action;}
  }
  return best;
}

function openingPlanPosition(view: PlayerView): string {
  return JSON.stringify([view.phase, view.turn, view.revision, view.activePlayer, view.choicePending, view.self, view.opponent]);
}

function strongSearch(view:PlayerView,s:GameState,actor:PlayerId,difficulty:BotDifficulty,settings:BotOptions):Action[]{
  const w=settings.weights??DEFAULT_BOT_WEIGHTS,config=botSearchConfig(difficulty),end:Action={type:'endTurn'};
  const deadline=settings.deadlineMs===undefined?Infinity:performance.now()+Math.max(50,settings.deadlineMs);
  const inOpening=s.turn<=(settings.openingHorizon??8);
  const transition=settings.openingSearch?.transition;
  const inTransition=!inOpening&&transition!==undefined&&s.turn<=transition.throughTurn;
  const openingSearch=inOpening?settings.openingSearch:inTransition
    ? {...settings.openingSearch,...transition,visibleReply:false,evaluation:undefined}:undefined;
  const memory = inOpening && openingSearch?.carryOpeningPlan && view.opponent.secretCount === 0
    ? settings.openingPlan : undefined;
  const previous = memory?.next;
  if (settings.openingPlan) delete settings.openingPlan.next;
  const carried = previous && previous.position === openingPlanPosition(view) ? previous.tail : undefined;
  const lightSample=openingSearch?.evaluation==='selective-sampled-response';
  const sampledRank=openingSearch?.evaluation==='sampled-rank';
  const sampledResponse=lightSample||sampledRank||openingSearch?.evaluation==='sampled-response';
  const policy=sampledResponse?3:openingSearch?.evaluation==='persistent'?2:settings.policyVersion??(difficulty===25?2:1);
  const adaptive=policy>=2,pairedRisk=policy===3;
  const confirmProjectedLethal=adaptive||openingSearch?.confirmProjectedLethal===true;
  const getOptions=(s:GameState)=>adaptive?optimizedOptions(s,actor):options(s,actor,true);
  const openingOptions=inOpening||inTransition;
  const apply=openingSearch?.positionCopy==='plain'?applyProjectedAction:applyAction;
  const starts=settings.openingPruneRoots&&openingOptions?optimizedOptions(s,actor,true):getOptions(s);
  const rootLimit=Math.max(starts.length,openingSearch?.nodes??settings.nodeLimit??config.nodes);
  const depthLimit=openingSearch?.depth??config.depth;
  const beam=openingSearch?.beam??config.beam;
  const opening=settings.openingReply, enemy=(1-actor) as PlayerId;
  const replyCost=opening?2*(1+opening.nodesPerMove):0;
  const canReply=opening&&inOpening&&s.players[actor].board.length>0
    &&s.players[enemy].board.length>0&&starts.length+replyCost<=rootLimit;
  const expired=()=>performance.now()>=deadline,known=new Set(view.self.hand.map(h=>h.instanceId));
  if (inOpening && openingSearch?.knownWeaponLethal && view.opponent.secretCount === 0) {
    const action = knownWeaponLethal(s, actor, starts, expired);
    if (action) {
      if (settings.decision) {settings.decision.lethal=true;settings.decision.legalActions=starts.length;}
      return [action, end];
    }
  }
  const boardValue = (state: GameState) => weightedValue(state,actor,w,adaptive,openingSearch);
  const clearAdjustment = (state: GameState) => openingSearch?.forecastStartOfTurnClears
    ? forecastStartOfTurnClear(state,actor,boardValue,apply,expired,openingSearch.valueDevelopmentDeniedByClear) : 0;
  const opponentHealth = view.opponent.health + view.opponent.armor;
  const raceEnabled = openingSearch?.openingDamageRace === true || (openingSearch?.openingDamageRace === 'closing'
    && opponentHealth <= 20 && view.self.health + view.self.armor >= opponentHealth);
  const raceAdjustment = (state: GameState) => raceEnabled ? damageRace(state,actor,known) : 0;
  const overloadAdjustment = (state: GameState) => openingSearch?.valueOverloadDevelopmentRisk
    ? overloadDevelopmentPenalty(state,actor,w,known) : 0;
  const base = boardValue(s) + clearAdjustment(s) + raceAdjustment(s) - overloadAdjustment(s);
  const lethalThrough=settings.openingSearch?.exactLethalThrough;
  if (lethalThrough !== undefined && s.turn <= lethalThrough && view.opponent.secretCount === 0) {
    const attack = attackLethal(s, actor, expired);
    if (attack) {
      if(settings.decision){settings.decision.lethal=true;settings.decision.legalActions=starts.length;}
      return [attack,end];
    }
  }
  const valueFor=(r:GameState,path:Action[]):number=>{
    if(confirmProjectedLethal&&r.phase==='finished'&&r.winner===actor
        &&(view.opponent.secretCount>0||r.rng!==s.rng&&!confirmsLethal(s,actor,path,view.opponent.secretCount,expired)))return base+16;
    const currentValue=boardValue(r) + clearAdjustment(r) + raceAdjustment(r) - overloadAdjustment(r);
    return openingSearch?.valueScheduledBoard&&r.phase==='playing' ? currentValue+scheduledBoardValue(r,actor,w) : currentValue;
  };
  const trackPath = confirmProjectedLethal || !!memory;
  const rootStates = memory ? new Map<Action, GameState>() : undefined;
  let used=0,frontier:SearchNode[]=[],best=new Map<Action,SearchNode>(),seen=new Set<string>();
  for(const a of starts){
    // Real-time clients may have unusually many targets on a full board. A
    // partially evaluated legal root is better than blocking the entire game.
    if(used>0&&expired())break;
    const r=legalResult(s,actor,a,apply);used++;if(!r)continue;
    const path=trackPath?[a]:[],bonus=actionBonus(s,a,actor),v=valueFor(r,path)+bonus;
    const node={state:r,first:a,value:v,bonus,rank:v,...(trackPath?{path}:{})};best.set(a,node);
    rootStates?.set(a,r);
    if(r.phase==='finished'&&r.winner===actor&&(!confirmProjectedLethal||v>90000)){
      if(settings.decision){settings.decision.lethal=true;settings.decision.legalActions=best.size;}
      return[a,end];
    }
    if(r.phase==='playing'&&r.activePlayer===actor&&!r.pendingChoice)frontier.push(node);
  }
  if(settings.decision)settings.decision.legalActions=best.size;
  const breadth=(nodes:SearchNode[])=>{
    nodes.sort((a,b)=>b.rank-a.rank);
    // Preserve root diversity rather than spending every branch on one trade.
    const counts=new Map<Action,number>(),result:SearchNode[]=[];
    for(const n of nodes){const key=adaptive||openingSearch?stateKeyV2(n.state):stateKey(n.state);if(seen.has(key)||(counts.get(n.first)??0)>=Math.max(2,Math.ceil(beam/3)))continue;seen.add(key);counts.set(n.first,(counts.get(n.first)??0)+1);result.push(n);if(result.length>=beam)break;}
    return result;
  };
  const boardKey=(node:SearchNode)=>JSON.stringify(node.state.players.map(p=>p.board.map(minion=>{
    const {instanceId,attacksRemaining,attacksMadeThisTurn,...visible}=minion;
    return visible;
  })));
  const challenger=(ranked:SearchNode[])=>{
    if(!opening?.distinctBoard||ranked.length<2)return ranked[1];
    const firstBoard=boardKey(ranked[0]);
    return ranked.slice(1).find(node=>boardKey(node)!==firstBoard);
  };
  const initial=canReply&&opening.closeRootsOnly
    ? [...best.values()].sort((a,b)=>b.value-a.value) : [];
  const alternate=challenger(initial);
  const tryReply=canReply&&(!opening.closeRootsOnly||!!alternate
    &&alternate.value>base+.06&&initial[0].value-alternate.value<=opening.margin);
  const ownLimit=tryReply?rootLimit-replyCost:rootLimit;
  if (carried && memory) {
    const first = JSON.stringify(carried[0]);
    let node = frontier.find(root => JSON.stringify(root.first) === first);
    if (node && node.state.rng === s.rng) {
      memory.matched++;
      for (const action of carried.slice(1, depthLimit)) {
        if (used >= ownLimit || expired() || action.type === 'endTurn'
          || (action.type === 'playCard' && !known.has(action.instanceId))) break;
        const result = legalResult(node.state, actor, action, apply);
        used++;
        if (!result || result.rng !== s.rng || result.pendingChoice) break;
        const path: Action[] = [...node.path ?? [], action];
        const bonus: number = node.bonus + actionBonus(node.state, action, actor);
        const value: number = valueFor(result, path) + bonus;
        node = {state: result, first: node.first, value, bonus, rank: value, path};
        if (value > best.get(node.first)!.value) {
          best.set(node.first, node);
          memory.improved++;
        }
        if (result.phase !== 'playing' || result.activePlayer !== actor) break;
      }
    }
  }
  frontier=breadth(frontier);
  function* continuations(layer:SearchNode[]):Generator<[SearchNode,Action]>{
    if(settings.openingCoinFollowup&&inOpening){
      const coinId=s.players[actor].hand.find(card=>s.catalog[card.cardId]?.kind==='coin')?.instanceId;
      const branch=coinId&&layer.find(({first})=>first.type==='playCard'&&first.instanceId===coinId);
      if(branch){
        const affordable=new Set(starts.flatMap(action=>action.type==='playCard'?[action.instanceId]:[]));
        const options=getOptions(branch.state);
        const unlocked=options.find(action=>action.type==='playCard'&&!affordable.has(action.instanceId)&&known.has(action.instanceId));
        if(unlocked){
          yield [branch,unlocked];
          for(const node of layer)for(const action of node===branch?options:getOptions(node.state)){
            if(action!==unlocked)yield [node,action];
          }
          return;
        }
      }
    }
    if(!settings.openingBalancedBeam||!openingOptions){
      for(const node of layer)for(const action of getOptions(node.state))yield [node,action];
      return;
    }
    const optionsForBranch=settings.openingPruneOptions ? (state:GameState)=>optimizedOptions(state,actor,true) : getOptions;
    const active=layer.map(node=>{
      const actions=optionsForBranch(node.state);
      if(settings.openingTradeFirst){
        const scores=new Map(actions.map(action=>[action,Math.max(0,minionTradePriority(node.state,actor,action))]));
        actions.sort((a,b)=>scores.get(b)!-scores.get(a)!);
      }
      return {node,actions:openingSearch?.alternateDevelopmentAndCombat
        ? alternateDevelopmentAndCombat(actions) : actions.values()};
    });
    while(active.length){
      for(let i=0;i<active.length;){
        const branch=active[i], option=branch.actions.next();
        if(option.done){active.splice(i,1);continue;}
        yield [branch.node,option.value];
        i++;
      }
    }
  }
  for(let depth=1;depth<depthLimit&&frontier.length&&used<ownLimit&&!expired();depth++){
    const next:SearchNode[]=[];
    for(const [node,a] of continuations(frontier)){
      if(used>=ownLimit||expired())break;
      if(a.type==='playCard'&&!known.has(a.instanceId))continue;
      const r=legalResult(node.state,actor,a,apply);used++;if(!r)continue;
      const path=trackPath?[...node.path??[],a]:[],bonus=node.bonus+actionBonus(node.state,a,actor),v=valueFor(r,path)+bonus;
      const child={state:r,first:node.first,value:v,bonus,rank:v+(30-r.players[(1-actor) as PlayerId].health)*.08,...(trackPath?{path}:{})};
      if(r.phase==='finished'&&r.winner===actor&&(!confirmProjectedLethal||v>90000)){
        if(settings.decision)settings.decision.lethal=true;
        return[node.first,...[...best.keys()].filter(a=>a!==node.first),end];
      }
      if(v>(best.get(node.first)?.value??-Infinity))best.set(node.first,child);
      if(r.phase==='playing'&&r.activePlayer===actor&&!r.pendingChoice)next.push(child);
    }
    frontier=breadth(next);
  }
  const ranked=[...best.values()].sort((a,b)=>b.value-a.value);
  const forecastHeroReply = openingSearch?.forecastHeroCombatReply && !view.opponent.heroPowerDisabled
    && !!heroCombatPower(s.players[enemy]);
  if (openingSearch?.visibleReply && ranked.length >= 2 && view.opponent.secretCount === 0
      && (s.players[enemy].board.length || s.players[enemy].weapon || forecastHeroReply)) {
    const distinct = new Set<string>();
    const finalists: SearchNode[] = [];
    for (const node of ranked) {
      if (node.value <= base + .06 || ranked[0].value - node.value > 5) break;
      const key = JSON.stringify([node.state.players.map(p => [p.health,p.armor,p.weapon]),boardKey(node)]);
      if (distinct.has(key)) continue;
      distinct.add(key);
      finalists.push(node);
      if (finalists.length === 3) break;
    }
    if (finalists.length >= 2) {
      const scored = finalists.map(node => ({node, score:node.value - .65 * visibleCombatLoss(
        node.state, actor, boardValue, apply, expired,openingSearch.expandedPublicCombatReply,forecastHeroReply,
      )}));
      if (!expired()) {
        scored.sort((a, b) => b.score - a.score);
        const chosen = scored[0].node;
        if (chosen !== ranked[0]) {ranked.splice(ranked.indexOf(chosen), 1);ranked.unshift(chosen);}
      }
    }
  }
  const first=ranked[0], second=tryReply?challenger(ranked):undefined;
  if(tryReply&&second&&used+replyCost<=rootLimit&&first.value>base+.06&&second.value>base+.06
      &&first.value-second.value<=opening.margin&&!expired()){
    const loss=(node:SearchNode)=>{
      const state=node.state;
      if(state.phase!=='playing'||state.pendingChoice)return null;
      const reply=state.activePlayer===actor?legalResult(state,actor,end):state;
      if(!reply||reply.phase!=='playing'||reply.pendingChoice)return null;
      const hand=reply.players[enemy].hand;
      const hidden=opening.possibleSpell&&hand.find(card=>card.instanceId.startsWith('__bot_'));
      const targetState=hidden&&opening.possibleSpell ? {
        ...reply, players:reply.players.map((player,side)=>side===enemy?{
          ...player, hand:hand.map(card=>card===hidden?{...card,cardId:opening.possibleSpell!}:card),
        }:player) as GameState['players'],
      } : reply;
      const before=weightedValue(targetState,actor,w,adaptive);
      let worst=0, tested=0;
      const replies=options(targetState,enemy,true);
      const attacks=replies.filter(action=>action.type==='attack'&&action.target.kind==='minion');
      if(opening.prioritizeThreats)attacks.sort((a,b)=>minionTradePriority(targetState,enemy,b)-minionTradePriority(targetState,enemy,a));
      const removal=hidden&&replies.find(action=>action.type==='playCard'&&action.instanceId===hidden.instanceId);
      for(const action of removal?[removal,...attacks]:attacks){
        if(tested++===opening.nodesPerMove||expired())break;
        const after=legalResult(targetState,enemy,action);
        if(after)worst=Math.min(worst,weightedValue(after,actor,w,adaptive)-before);
      }
      return worst;
    };
    const firstLoss=loss(first), secondLoss=loss(second);
    if(firstLoss!==null&&secondLoss!==null&&!expired()){
      const gain=secondLoss-firstLoss;
      const changed=second.value+gain>first.value;
      opening.observe?.(changed,gain);
      if(changed){ranked.splice(ranked.indexOf(second),1);ranked.unshift(second);}
    }
  }
  const selectiveSample = sampledResponse && ranked.length >= 2
    && (!lightSample || s.turn <= 16) && s.players[enemy].board.length >= (lightSample ? 2 : 1)
    && ranked[1].value > base + .06 && ranked[0].value - ranked[1].value <= (lightSample ? 2 : 5);
  const responses=Math.min(sampledResponse?(selectiveSample?2:0):settings.responseLimit??config.responses,ranked.length);
  if(adaptive&&responses>0&&!expired()){
    const shortlist=ranked.slice(0,responses),cap=(x:number)=>Math.max(-14,x),sampleSalts=difficulty>=20?[43,991]:[43];
    const responseNodes=sampledResponse?(lightSample?8:sampledRank?10:12):config.responseNodes;
    const risk=(position:GameState)=>sampleSalts.reduce((sum,salt)=>sum+cap(enemyResponse(position,actor,w,responseNodes,salt,expired,true,pairedRisk?view.revision:undefined,apply,lightSample||sampledRank)),0)/sampleSalts.length;
    // Imperfect-information responses are estimates, not proof of a defeat.
    // Cap and centre the risk relative to passing so speculative enemy cards
    // cannot dominate guaranteed current-board improvements.
    const pass=sampledRank?0:risk(s),scores:SearchNode[]=[];
    for(const n of shortlist){if(expired())break;const change=risk(n.state)-pass;if(expired())break;
      const secretRisk=view.opponent.secretCount>0?sampleSalts.reduce((sum,salt)=>sum+visibleSecretRisk(s,actor,n.path??[n.first],view.opponent.secretCount,salt,w,n.value),0)/sampleSalts.length:0;
      scores.push({...n,rank:n.value+.28*change+.22*secretRisk});}
    if (scores.length === shortlist.length) {
      scores.sort((a,b) => b.rank - a.rank);
      const selected = scores.filter(node => sampledRank
        ? node.value > base + .06
        : node.rank > base + .06 && node.value > base - .6);
      const selectedActions = new Set(selected.map(node => node.first));
      const unselected = ranked.filter(node => !selectedActions.has(node.first));
      return [...selectedActions, ...unselected.filter(node => node.value > base + .06).map(node => node.first),
        end, ...unselected.filter(node => node.value <= base + .06).map(node => node.first)];
    }
  }
  if(responses>0&&!expired()){
    const shortlist=ranked.slice(0,responses),pass=enemyResponse(s,actor,w,config.responseNodes,43,expired);
    const reranked:SearchNode[]=[];
    for(const n of shortlist){
      if(expired())break;
      const risk=enemyResponse(n.state,actor,w,config.responseNodes,43,expired);
      if(expired())break;
      reranked.push({...n,rank:n.value+.62*risk});
    }
    // Do not compare fully assessed moves against zero-risk unfinished runs.
    if(reranked.length!==shortlist.length)return [...ranked.filter(x=>x.value>base+.06).map(x=>x.first),end,...ranked.filter(x=>x.value<=base+.06).map(x=>x.first)];
    reranked.sort((a,b)=>b.rank-a.rank);
    const threshold=base+.62*pass+.06;
    const selected=reranked.filter(x=>x.rank>threshold);
    return [...selected.map(x=>x.first),end,...ranked.filter(x=>!selected.some(y=>y.first===x.first)).map(x=>x.first)];
  }
  const promising = ranked.filter(node => node.value > base + .06);
  const preferred = [...promising.map(node => node.first), end, ...ranked.filter(node => node.value <= base + .06).map(node => node.first)];
  if (openingSearch?.forecastPassSecret && !promising.length && view.opponent.secretCount===0) {
    const alternative=forecastPassSecret(s,actor,starts,w,boardValue,apply,expired);
    if (alternative && !expired()) return [alternative,...preferred.filter(action=>action!==alternative)];
  }
  if (openingSearch?.visibleCounterLethal && view.opponent.secretCount === 0
      && visibleCounterLethal(promising[0]?.state ?? s, actor, expired)) {
    const defensive = ranked.slice(0, 8).find(node => node !== promising[0] && !visibleCounterLethal(node.state, actor, expired));
    const alternative = defensive?.first ?? (promising.length && !visibleCounterLethal(s, actor, expired) ? end : undefined);
    if (alternative && !expired()) return [alternative, ...preferred.filter(action => action !== alternative)];
  }
  const chosen = promising[0];
  if (memory && chosen?.path && chosen.path.length > 2 && chosen.state.rng === s.rng) {
    const root = rootStates?.get(chosen.first);
    if (root?.phase === 'playing' && root.activePlayer === actor && root.turn === s.turn
      && !root.pendingChoice && root.rng === s.rng) {
      memory.next = {position: openingPlanPosition(getPlayerView(root, actor)), first: chosen.first, tail: chosen.path.slice(1)};
    }
  }
  return preferred;
}
/** Difficulty changes decisions, never resources or rules. The expert searches
 * two consecutive actions in a bounded beam, then replans after the real result. */
export function rankBotActions(view:PlayerView,catalog:Catalog,actor:PlayerId,difficulty:BotDifficulty=3,settings:BotOptions={}):Action[]{
  if(settings.decision){settings.decision.legalActions=0;settings.decision.lethal=false;}
  if(view.phase==='finished'||(view.phase==='playing'&&view.activePlayer!==actor))return[];
  if(!isBotDifficulty(difficulty))throw new Error('Invalid AI difficulty');
  catalog=snapshotBattleCatalog(catalog);
  if(view.choicePending){
    const cards=[...view.self.pendingChoice??[]];if(difficulty>=6)cards.sort((a,b)=>{
      const score=(id:string)=>{const c=catalog[id];return c?(c.cost<=view.self.mana?2:0)+(c.kind==='minion'?(c.attack+c.health)*.45:1.5)-c.cost*.15:0;};
      return score(b.cardId)-score(a.cardId);
    });
    if(settings.decision)settings.decision.legalActions=cards.length;
    return cards.map(c=>({type:'chooseDeckCard',instanceId:c.instanceId}));
  }
  const s=imagined(view,catalog,actor);
  const end:Action={type:'endTurn'};
  if(view.phase==='mulligan'){
    if(view.self.mulliganDone)return [];
    const threshold=difficulty===1?6:difficulty===2?5:difficulty>=4?3:4;
    const early=view.self.hand.some(h=>catalog[h.cardId].kind==='minion'&&catalog[h.cardId].cost<=2);
    return [{type:'mulligan',replace:view.self.hand.filter(h=>catalog[h.cardId].cost>=(difficulty>=6&&early?4:threshold)).map(h=>h.instanceId)}];
  }
  if(difficulty>=6)return strongSearch(view,s,actor,difficulty,settings);
  const advanced=difficulty>=4,ranked=evaluate(s,actor,advanced,options(s,actor,advanced));
  if(settings.decision){
    settings.decision.legalActions=ranked.length;
    settings.decision.lethal=ranked.some(x=>x.result.phase==='finished'&&x.result.winner===actor);
  }
  const positive=ranked.filter(x=>x.score>.15);
  const random=randomFor(view,actor);
  if(difficulty===1){
    // Beginner can overlook good moves or pass early, but won't choose
    // a visibly immediately losing move.
    const choices=ranked.filter(x=>(x.score>=-.75&&x.result.phase!=='finished')||(x.result.phase==='finished'&&x.result.winner===actor));
    for(let i=choices.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[choices[i],choices[j]]=[choices[j],choices[i]];}
    const actions=choices.map(x=>x.action);
    return random()<.28?[end,...actions]:[...actions,end];
  }
  if(difficulty===2&&positive.length>1){
    const index=Math.min(positive.length-1,random()<.55?0:random()<.65?1:2);
    const [choice]=positive.splice(index,1);positive.unshift(choice);
  }
  if(difficulty===5){
    const win=ranked.find(x=>x.result.phase==='finished'&&x.result.winner===actor);
    if(win)return [win.action,...positive.filter(x=>x!==win).map(x=>x.action),end];
    const knownHand=new Set(view.self.hand.map(h=>h.instanceId));
    const first=ranked.filter(x=>x.result.phase==='playing').slice(0,6);
    const base=value(s,actor,true);
    const searched=first.map(x=>{
      const next=options(x.result,actor,true).filter(a=>a.type!=='playCard'||knownHand.has(a.instanceId));
      // Don't plan on playing a card drawn from the unknown deck.
      const follow=evaluate(x.result,actor,true,next)[0];
      const final=follow?.result;
      const wins=final?.phase==='finished'&&final.winner===actor;
      if(wins&&settings.decision)settings.decision.lethal=true;
      const improvement=follow?Math.max(0,value(follow.result,actor,true)-value(x.result,actor,true)):0;
      return {action:x.action,score:wins?1e6:value(x.result,actor,true)-base+.85*improvement+.1*x.score};
    }).filter(x=>x.score>.15).sort((a,b)=>b.score-a.score);
    return [...searched.map(x=>x.action),...positive.filter(x=>!searched.some(y=>y.action===x.action)).map(x=>x.action),end];
  }
  return [...positive.map(x=>x.action),end];
}
