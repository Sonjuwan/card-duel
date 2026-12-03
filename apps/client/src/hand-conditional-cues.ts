import type {Card, CardInstance, Catalog, EffectCondition, PlayerView} from '../../../packages/engine/src/index.ts';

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
      case 'undeadDeath':return condition.when==='ownTurn'?own.undeadDiedOwnTurn===view.turn:own.undeadDiedOpponentTurn===view.turn-1;
      default:return undefined;
    }
  };
  if(card.kind==='coin'||card.kind==='secret')return false;
  const effects=(card.kind==='spell'?card.effects:card.battlecry)??[];
  const choices=card.kind==='spell'||card.kind==='minion'?card.choices??[]:[];
  return [...effects,...choices.flatMap(choice=>choice.effects??[])].some(effect=>{
    if('condition' in effect&&effect.condition&&matches(effect.condition)!==true)return false;
    if('condition' in effect&&effect.condition)return true;
    if('bonusIf' in effect&&effect.bonusIf&&matches(effect.bonusIf.condition)===true)return true;
    return effect.kind==='damage'&&(!!effect.bonusIfCombo&&own.cardsPlayedThisTurn>0||
      !!effect.bonusIfHeroHealthAtMost&&own.health<=effect.bonusIfHeroHealthAtMost.health);
  });
}
