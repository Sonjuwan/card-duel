import assert from 'node:assert/strict';
import {candidates} from '../packages/engine/src/index.ts';
import {startTutorialBattle,tutorialMove,tutorialOpponentAction} from '../apps/client/src/tutorial-adventure.ts';

export const hero=player=>({kind:'hero',player});
export const minion=instanceId=>({kind:'minion',instanceId});
export const elapsed=state=>Math.ceil(state.turn/2);
const same=(left,right)=>left?.kind===right?.kind&&(left?.kind==='hero'?left.player===right.player:left?.instanceId===right?.instanceId);

export function runner(catalog,index,saved){
  let state=saved??startTutorialBattle(index,catalog);
  const move=(action,actor=0)=>{state=tutorialMove(state,actor,action,'TUTORIAL-'+index).state;return result;};
  const opponent=()=>{
    for(let n=0;n<32&&state.phase==='playing'&&state.activePlayer===1;n++)move(tutorialOpponentAction(state,index),1);
    assert.ok(state.phase==='finished'||state.activePlayer===0);
    return result;
  };
  const unit=(side,id)=>{const item=state.players[side].board.find(card=>card.cardId===id&&card.attacksRemaining>0)??state.players[side].board.find(card=>card.cardId===id);return item&&minion(item.instanceId);};
  const playAction=(id,target)=>{
    const instance=state.players[0].hand.find(card=>card.cardId===id)?.instanceId;
    return candidates(state,0).find(action=>action.type==='playCard'&&action.instanceId===instance&&same(action.target,target));
  };
  const result={
    get state(){return state;},
    move,opponent,advance:()=>{move({type:'endTurn'});return opponent();},
    enemy:id=>unit(1,id),own:id=>unit(0,id),
    play(id,target){const action=playAction(id,target);assert.ok(action,`play ${id} (turn ${elapsed(state)})`);return move(action);},
    tryPlay(id,target){const action=playAction(id,target);return action?move(action):result;},
    attack(id,target){const from=unit(0,id);assert.ok(from,id);return move({type:'attack',attackerId:from.instanceId,target});},
    heroAttack:target=>move({type:'heroAttack',target}),
    power:target=>move({type:'heroPower',target}),
  };
  return result;
}
