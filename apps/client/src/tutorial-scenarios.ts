import {applyAction,createGame,getPlayerView} from '../../../packages/engine/src/index.ts';
import type {Action,BattleVisualEvent,CardInstance,Catalog,GameState,Minion,PlayerId,Target} from '../../../packages/engine/src/index.ts';
import type {RoomView} from '../../../packages/protocol.ts';
import {describeAcceptedAction} from '../../../packages/battle-animation.ts';
import {basicDeck} from '../../../packages/basic-decks.ts';

const hero=(player:PlayerId):Target=>({kind:'hero',player});
const minion=(instanceId:string):Target=>({kind:'minion',instanceId});
type Plan={kind:'play'|'attack'|'power'|'weaponAttack';id?:string;target?:string|PlayerId}|{kind:'end'|'mulligan'};
const play=(id:string,target?:string|PlayerId):Plan=>({kind:'play',id,target});
const attack=(id:string,target:string|PlayerId):Plan=>({kind:'attack',id,target});
const end:Plan={kind:'end'};
type Setup={mana?:number;hand?:string[];own?:string[];enemy?:string[];enemyHand?:string[];next?:string[];warrior?:boolean;health?:number;enemyHealth?:number;mulligan?:boolean;freshOwn?:boolean};
type Exercise={
  setup:Setup; plans:(s:GameState)=>Plan[]; done:(s:GameState)=>boolean;
  opponent?:Plan[]; history?:boolean;
};
const has=(s:GameState,id:string,player:PlayerId=0)=>s.players[player].board.some(card=>card.cardId===id);
const health=(s:GameState,id:string)=>s.players[0].board.find(card=>card.cardId===id)?.health;
const mana=(s:GameState)=>s.players[0].mana;
export const exercises:Record<string,Exercise>={
  '3-1':{setup:{mulligan:true},plans:()=>[{kind:'mulligan'}],done:s=>s.phase==='playing'&&['reef_scout','river_lizard','wolf'].every(id=>s.players[0].hand.some(card=>card.cardId===id))&&!s.players[0].hand.some(card=>card.cardId==='ogre')},
  '3-2':{setup:{mana:2,hand:['river_lizard','flame_sphere','ogre']},plans:()=>[],done:()=>false},
  '3-3':{setup:{mana:2,hand:['river_lizard','flame_sphere','ogre'],enemyHand:['reef_scout']},plans:()=>[play('river_lizard')],done:s=>has(s,'river_lizard')&&health(s,'river_lizard')===3&&mana(s)===0},
  '3-4':{setup:{mana:2,freshOwn:true,own:['river_lizard'],enemyHand:['reef_scout']},opponent:[play('reef_scout'),end],
    plans:s=>s.turn===1?[end]:[attack('river_lizard','reef_scout')],done:s=>s.turn===3&&!has(s,'reef_scout',1)&&health(s,'river_lizard')===1&&s.players[0].board[0].attacksRemaining===0},
  '3-5':{setup:{mana:4,hand:['flame_sphere','river_lizard'],enemy:['snow_brute']},plans:()=>[play('flame_sphere','snow_brute')],done:s=>!has(s,'snow_brute',1)&&mana(s)===0},
  '3-6':{setup:{mana:1,hand:['archer'],enemy:['reef_scout']},plans:()=>[play('archer','reef_scout')],done:s=>has(s,'archer')&&!has(s,'reef_scout',1)&&mana(s)===0},
  '3-7':{setup:{mana:2,enemy:['reef_scout']},plans:()=>[{kind:'power',target:'reef_scout'}],done:s=>!has(s,'reef_scout',1)&&mana(s)===0&&s.players[0].heroPowerUsed},
  '3-8':{setup:{warrior:true,mana:2,hand:['iron_axe'],enemy:['wolf']},plans:s=>s.players[0].weapon?[{kind:'weaponAttack',target:'wolf'}]:[play('iron_axe')],
    done:s=>!has(s,'wolf',1)&&s.players[0].health===27&&s.players[0].weapon?.durability===1},
  '3-9':{setup:{mana:3,hand:['ice_barrier'],enemy:['river_lizard']},opponent:[attack('river_lizard',0),end],
    plans:s=>s.players[0].secrets.length?[end]:[play('ice_barrier')],done:s=>!s.players[0].secrets.length&&s.players[0].health===30&&s.players[0].armor===6},
  '3-10':{setup:{mana:10,hand:['river_lizard','reef_scout','wolf','ice_shard','flame_sphere','arcane_notes','ogre']},history:true,plans:()=>[],done:()=>false},
  '4-1':{setup:{own:['river_lizard'],enemy:['reef_scout']},plans:()=>[attack('river_lizard','reef_scout')],done:s=>!has(s,'reef_scout',1)&&health(s,'river_lizard')===1},
  '4-2':{setup:{mana:3,hand:['reef_scout','river_lizard','ogre']},plans:s=>['reef_scout','river_lizard'].filter(id=>!has(s,id)).map(id=>play(id)),done:s=>mana(s)===0&&has(s,'reef_scout')&&has(s,'river_lizard')},
  '4-3a':{setup:{own:['snow_brute'],enemy:['frost_guard','wolf']},plans:()=>[attack('snow_brute','frost_guard')],done:s=>!has(s,'frost_guard',1)&&health(s,'snow_brute')===3},
  '4-3b':{setup:{health:3,mana:2,hand:['frost_guard'],enemy:['wolf']},opponent:[attack('wolf','frost_guard'),end],
    plans:s=>has(s,'frost_guard')?[end]:[play('frost_guard')],done:s=>s.activePlayer===0&&s.turn===3&&s.players[0].health===3&&!has(s,'frost_guard')&&!has(s,'wolf',1)},
  '4-4':{setup:{mana:2,hand:['mana_burst'],enemy:['reef_scout','reef_scout','reef_scout']},plans:()=>[play('mana_burst')],done:s=>s.players[1].board.length===0&&mana(s)===0},
  '4-5':{setup:{mana:3,hand:['arcane_notes'],own:['ogre'],next:['river_lizard','flame_sphere']},plans:()=>[play('arcane_notes')],
    done:s=>mana(s)===0&&s.players[0].hand.map(card=>card.cardId).join() === 'river_lizard,flame_sphere'},
  '4-6a':{setup:{mana:1,hand:['wild_boar']},plans:s=>has(s,'wild_boar')?[attack('wild_boar',1)]:[play('wild_boar')],done:s=>s.turn===1&&s.players[1].health===29},
  '4-6b':{setup:{mana:4,hand:['citadel_knight'],enemy:['reef_scout']},plans:s=>has(s,'citadel_knight')?[attack('citadel_knight','reef_scout')]:[play('citadel_knight')],
    done:s=>s.turn===1&&!has(s,'reef_scout',1)&&health(s,'citadel_knight')===2},
  '4-7':{setup:{mana:4,enemyHealth:8,hand:['flame_sphere'],own:['river_lizard']},
    plans:s=>[...(mana(s)?[play('flame_sphere',1)]:[]),...(s.players[0].board[0].attacksRemaining?[attack('river_lizard',1)]:[])],
    done:s=>s.phase==='finished'&&s.winner===0&&s.players[1].health===0},
};

export function tutorialState(catalog:Catalog,setup:Setup):GameState{
  const [player,opponent]=setup.warrior?['warrior','mage'] as const:['mage','warrior'] as const;
  const deck=basicDeck(catalog,player);
  if(setup.mulligan&&!deck.cards.includes('wolf')){
    const replace=deck.cards.findIndex(id=>!['reef_scout','river_lizard','ogre'].includes(id));
    deck.cards[replace]='wolf';
  }
  const base=createGame(catalog,[deck,basicDeck(catalog,opponent)],{seed:29,firstPlayer:0});
  const instance=(cardId:string):CardInstance=>{
    if(!catalog[cardId]||cardId.startsWith('exp1_'))throw Error('Invalid tutorial card: '+cardId);
    return {instanceId:'tutorial-'+base.nextId++,cardId};
  };
  const board=(ids:string[],ready:boolean):Minion[]=>ids.map(id=>{
    const card=catalog[id];
    if(card?.kind!=='minion')throw Error('Expected a tutorial minion: '+id);
    return {...instance(id),attack:card.attack,health:card.health,maxHealth:card.health,attacksRemaining:Number(ready),
      summonedTurn:0,keywords:[...card.keywords??[]],enteredOrder:base.nextEntryOrder!++};
  });
  const [own,enemy]=base.players;
  if(setup.mulligan){
    const pool=[...own.hand,...own.deck];
    const take=(id:string)=>{const i=pool.findIndex(card=>card.cardId===id);if(i<0)throw Error('Missing card in the basic deck: '+id);return pool.splice(i,1)[0];};
    own.hand=['reef_scout','river_lizard','ogre'].map(take);
    own.deck=[take('wolf'),...pool];
    return applyAction(base,1,{type:'mulligan',replace:[]});
  }
  base.phase='playing';
  base.turn=1;
  Object.assign(own,{health:setup.health??30,mana:setup.mana??0,maxMana:setup.mana??0,mulliganDone:true,hand:(setup.hand??[]).map(instance),board:board(setup.own??[],true)});
  Object.assign(enemy,{health:setup.enemyHealth??30,mulliganDone:true,hand:(setup.enemyHand??[]).map(instance),board:board(setup.enemy??[],false)});
  if(setup.freshOwn){own.mana=0;for(const unit of own.board){unit.attacksRemaining=0;unit.summonedTurn=1;}}
  if(setup.next)own.deck=[...setup.next.map(instance),...own.deck];
  return base;
}

export function planAction(state:GameState,actor:PlayerId,plan:Plan):Action{
  if(plan.kind==='end')return {type:'endTurn'};
  const own=state.players[actor],other=state.players[actor===0?1:0];
  if(plan.kind==='mulligan')return {type:'mulligan',replace:[own.hand.find(card=>card.cardId==='ogre')!.instanceId]};
  if(!('target' in plan)&&!('id' in plan))throw Error('Invalid tutorial action');
  const target=typeof plan.target==='number'?hero(plan.target):plan.target?minion(other.board.find(card=>card.cardId===plan.target)!.instanceId):undefined;
  if(plan.kind==='play')return {type:'playCard',instanceId:own.hand.find(card=>card.cardId===plan.id)!.instanceId,target};
  if(plan.kind==='power')return {type:'heroPower',target};
  if(plan.kind==='weaponAttack')return {type:'heroAttack',target:target!};
  return {type:'attack',attackerId:own.board.find(card=>card.cardId===plan.id)!.instanceId,target:target!};
}

function comparable(action:Action){
  if(action.type==='playCard')return [action.type,action.instanceId,action.target??null];
  if(action.type==='attack')return [action.type,action.attackerId,action.target];
  if(action.type==='heroAttack'||action.type==='heroPower')return [action.type,action.target??null];
  if(action.type==='mulligan')return [action.type,action.replace];
  return [action.type];
}
export function acceptedExerciseAction(state:GameState,exercise:Exercise,action:Action){
  return exercise.plans(state).some(plan=>JSON.stringify(comparable(planAction(state,0,plan)))===JSON.stringify(comparable(action)));
}
export function tutorialRoom(state:GameState,code:string,animation?:RoomView['animation']):RoomView{
  return {code,seat:0,mode:'bot',botEngine:'device',animationSpeed:'normal',opponentConnected:true,status:state.phase==='finished'?'finished':'playing',state:getPlayerView(state,0),animation};
}
export function tutorialMove(state:GameState,actor:PlayerId,action:Action,code:string){
  const events:BattleVisualEvent[]=[];
  const next=applyAction(state,actor,action,{visualEvent:event=>events.push(event)});
  return {state:next,room:tutorialRoom(next,code,describeAcceptedAction(state,next,actor,action,events))};
}
