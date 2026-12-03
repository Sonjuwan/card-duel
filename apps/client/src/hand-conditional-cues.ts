import {hasKeyword} from '../../../packages/engine/src/index.ts';
import type {Card, CardInstance, Catalog, Effect, EffectCondition, PlayerView} from '../../../packages/engine/src/index.ts';

/** Only indicate a bonus if it can be decided before choosing a target. */
export function hasActiveHandBonus(card:Card,item:CardInstance,view:PlayerView,catalog:Catalog):boolean{
  const own=view.self,enemy=view.opponent;
  const tribeCount=(board:typeof own.board,tribe:string)=>board.filter(minion=>{
    const definition=catalog[minion.cardId];
    return minion.health>0&&definition?.kind==='minion'&&definition.tribe===tribe;
  }).length;
  const matches=(condition:EffectCondition):boolean|undefined=>{
    switch(condition.kind){
      case 'all':{
        const values=condition.conditions.map(matches);
        return values.includes(false)?false:values.includes(undefined)?undefined:true;
      }
      case 'any':{
        const values=condition.conditions.map(matches);
        return values.includes(true)?true:values.includes(undefined)?undefined:false;
      }
      case 'not':{const result=matches(condition.condition);return result===undefined?undefined:!result;}
      case 'combo':return own.cardsPlayedThisTurn>0;
      case 'previousCards':return own.cardsPlayedThisTurn>=condition.min;
      case 'resonance':return ((own.elementalStreak??0)>=(condition.minTurns??1))!==!!condition.negate;
      case 'dragonHand':return own.hand.some(held=>{
        const definition=catalog[held.cardId];
        return held.instanceId!==item.instanceId&&definition?.kind==='minion'&&definition.tribe==='dragon';
      })!==!!condition.negate;
      case 'friendlyTribe':return tribeCount(own.board,condition.tribe)>=(condition.minCount??1);
      case 'tribeDiversity':return condition.tribes.filter(tribe=>tribeCount(own.board,tribe)>=condition.minEach).length>=condition.minTribes;
      case 'enemyMinionCount':return enemy.board.length>=condition.minCount;
      case 'hasSecret':return own.secrets.length>0;
      case 'hasWeapon':return !!own.weapon;
      case 'enemyWeapon':return !!enemy.weapon;
      case 'enemyDeckCount':return enemy.deckCount>=condition.min;
      case 'lockedMana':return own.lockedMana>=condition.minCount;
      case 'partMastery':return new Set([...(own.partIdsUsed??[]),...(card.kind==='spell'&&card.part?[card.id]:[])]).size>=condition.min;
      case 'spellsPlayed':return (own.spellsPlayedThisTurn??0)+(card.kind==='spell'||card.kind==='secret'?1:0)>=condition.minCount;
      case 'startingLargeCount':return (own.startingLargeMinions??0)>=condition.min;
      case 'boardCount': {
        const board=condition.target==='enemyMinions'?enemy.board:own.board;
        return board.filter(unit=>{
          const definition=catalog[unit.cardId];
          return unit.health>0&&definition?.kind==='minion'&&
            (condition.target!=='damagedOtherFriendlyMinions'||unit.health<unit.maxHealth)&&
            (condition.tribe===undefined||definition.tribe===condition.tribe)&&definition.tribe!==condition.excludeTribe&&
            definition.cost>=(condition.minCost??0)&&(!condition.keyword||hasKeyword(unit,condition.keyword));
        }).length>=condition.minCount;
      }
      case 'undeadDeath':return condition.when==='ownTurn'?own.undeadDiedOwnTurn===view.turn:own.undeadDiedOpponentTurn===view.turn-1;
      default:return undefined;
    }
  };
  if(card.kind==='coin'||card.kind==='secret')return false;
  const effects=(card.kind==='spell'?card.effects:card.battlecry)??[];
  const choices=card.kind==='spell'||card.kind==='minion'?card.choices??[]:[];
  const hasBonus=(group:Effect[])=>group.some(effect=>{
    const condition=effect.condition;
    if(condition&&matches(condition)!==true)return false;
    if('bonusIf' in effect&&effect.bonusIf&&matches(effect.bonusIf.condition)===true)return true;
    if(effect.kind==='damage'&&effect.bonusIfTribe&&tribeCount(own.board,effect.bonusIfTribe.tribe)>0)return true;
    if(effect.kind==='damage'&&(!!effect.bonusIfCombo&&own.cardsPlayedThisTurn>0||
      !!effect.bonusIfHeroHealthAtMost&&own.health<=effect.bonusIfHeroHealthAtMost.health))return true;
    if(!condition)return false;
    // Paired condition/negation branches express a default and an upgrade.
    // The ordinary branch must not light up the card before its upgrade.
    return condition.kind!=='not'||!group.some(alternative=>
      JSON.stringify(alternative.condition)===JSON.stringify(condition.condition));
  });
  return hasBonus(effects)||choices.some(choice=>hasBonus(choice.effects??[]));
}
