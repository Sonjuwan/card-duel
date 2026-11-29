import {rankBotActions} from '../engine/src/index.ts';

export const hasDawnOpponentTuning=(stage:number)=>Number.isInteger(stage)&&(stage>=1&&stage<=6||stage===13);
export const rankDawnAdaptiveActions:typeof rankBotActions=(view,catalog,actor,level,settings)=>
  rankBotActions(view,catalog,actor,level,{...settings,policyVersion:2});

/** Use the standard evaluator for legal moves, with a modest opening plan
 * for introduction opponents. A viable small minion prepares the board for
 * the next turn; later opponents use the full ordering and response search. */
export const rankDawnOpponentActions:typeof rankBotActions=(view,catalog,actor,level=3,settings={})=>{
  if(level===13)return rankDawnAdaptiveActions(view,catalog,actor,level,settings);
  if(level>6)return rankBotActions(view,catalog,actor,level,settings);
  const turn=Math.ceil(view.turn/2);
  let evaluation=level;
  if(level===1&&(view.phase!=='playing'||turn>2))evaluation=2;
  if(level===5&&view.phase==='playing')evaluation=4;
  if(level===6&&view.phase==='playing'&&turn<=4)evaluation=4;
  const actions=rankBotActions(view,catalog,actor,evaluation,settings);
  const openingTurns=5-level;
  if(view.phase!=='playing'||view.choicePending||turn>openingTurns||view.self.board.length>=2)return actions;
  const shortlist=actions.slice(0,level<=2?4:2);
  const development=shortlist.findIndex(action=>{
    if(action.type!=='playCard')return false;
    const held=view.self.hand.find(card=>card.instanceId===action.instanceId);
    const card=held&&catalog[held.cardId];
    return card?.kind==='minion'&&card.cost<=3;
  });
  if(development<=0||shortlist.slice(0,development).some(action=>action.type==='endTurn'))return actions;
  const [play]=actions.splice(development,1);
  return [play,...actions];
};
