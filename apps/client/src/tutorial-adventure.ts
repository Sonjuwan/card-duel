import {recordBattlePresentation} from '../../../packages/battle-presentation.ts';
import {describeAcceptedAction} from '../../../packages/battle-animation.ts';
import type {RoomView} from '../../../packages/protocol.ts';
import {applyAction,candidates,createGame,getPlayerView} from '../../../packages/engine/src/index.ts';
import type {Action,Catalog,GameState,HeroClass,PlayerId} from '../../../packages/engine/src/index.ts';
import manifest from '../../../data/tutorial/d179.json' with {type:'json'};

const titan='tutorial_training_titan';
const filler='tutorial_blank_spell';
export function tutorialCatalog(catalog:Catalog):Catalog{
  return {...catalog,[filler]:{id:filler,name:'빈 연습 주문',class:'neutral',cost:0,rarity:'basic',
    kind:'spell',collectible:false,description:'효과 없음.',effects:[{kind:'noEffect'}]},[titan]:{id:titan,name:'훈련용 거인',class:'neutral',cost:5,rarity:'basic',
    kind:'minion',tribe:'none',attack:10,health:10,collectible:false,description:'효과 없음.'}};
}
const scenes=[
  {location:'모험가 마을 훈련장',opponent:'훈련 교관',intro:'하수인을 내고 두 번 공격해 보세요.',win:'하수인을 제때 내고 공격해 승리했습니다.'},
  {location:'마을 밖 숲길',opponent:'숲길의 마법사',intro:'적의 위협에 맞춰 제거 수단을 골라 보세요.',win:'위협에 맞는 주문으로 전장을 지켰습니다.'},
  {location:'초원의 갈림길',opponent:'길목의 훈련 교관',intro:'첫 손패를 고르세요. 후공은 동전을 받습니다.',win:'동전과 속공으로 늑대를 막았습니다.'},
  {location:'왕국 관문',opponent:'관문의 수호자',intro:'도발 뒤의 위협과 상대 영웅의 생명력을 살펴보세요.',win:'두 턴에 걸쳐 마무리했습니다.'},
  {location:'변경 수비대 시험장',opponent:'변경 수비대 마법사',intro:'무기로 위협을 정리해 비늘 견습룡을 지키세요.',win:'첫 여정을 마쳤습니다. 이제 초원길로 갈 수 있습니다.'},
];
export const encounters=manifest.encounters.map((entry,index)=>({...entry,...scenes[index]}));

export function startTutorialBattle(index:number,catalog:Catalog){
  const match=encounters[index];
  const practice=index<2?{exclusiveDeckIds:[filler],practiceFiller:filler}:{};
  const decks=match.seats.map(seat=>{
    const cards=[...seat.opening,...seat.draws,...seat.remaining];
    if(index<2)while(cards.length<30)cards.push(filler);
    return {heroClass:seat.hero as HeroClass,cards};
  });
  const lessonOne={...practice,disableHeroPower:true as const};
  let state=createGame(tutorialCatalog(catalog),[decks[0],decks[1]],{
    seed:36800+index,firstPlayer:1,
    seats:[
      {startingHealth:match.seats[0].health,openingOrder:[...match.seats[0].opening,...match.seats[0].draws],
        ...(index===0?{...lessonOne,openingHandSize:0,skipOpeningCoin:true,skipDrawRounds:[2,3]}:index===1?{...practice,skipOpeningCoin:true,skipDrawRounds:[1,2,3,4,5]}:{})},
      {startingHealth:match.seats[1].health,openingOrder:[...match.seats[1].opening,...match.seats[1].draws],exclusiveDeckIds:index===3?[titan]:[],
        ...(index===0?{...lessonOne,openingHandSize:2,skipDrawRounds:[1,2,3]}:practice)},
    ],
  });
  state=applyAction(state,1,{type:'mulligan',replace:[]});
  return index===2?state:applyAction(state,0,{type:'mulligan',replace:[]});
}

function tutorialMulligan(state:GameState,action:Extract<Action,{type:'mulligan'}>,record:ReturnType<typeof recordBattlePresentation>){
  const own=state.players[0];
  const reserved=own.deck.slice(0,3);
  const golem=own.hand.find(card=>card.cardId==='arcane_golem')!;
  if(action.replace.length===0)return applyAction(state,0,action,record);
  // Keep early removal and taunt out of the redraws so the wolf still tests the coin and rush.
  const pool=own.deck.slice(3);
  const replacements=pool.filter(card=>state.catalog[card.cardId].cost>=4).slice(0,4);
  const replacementIds=new Set(replacements.map(card=>card.instanceId));
  const deck=[...replacements,...pool.filter(card=>!replacementIds.has(card.instanceId)),...reserved];
  const next=applyAction({...state,players:[{...own,deck},state.players[1]]},0,action,record);
  const lessonDraws=[reserved[0],action.replace.includes(golem.instanceId)?golem:reserved[1],reserved[2]];
  const lessonIds=new Set(lessonDraws.map(card=>card.instanceId));
  next.players[0].deck=[...lessonDraws,...next.players[0].deck.filter(card=>!lessonIds.has(card.instanceId))];
  return next;
}

const opponentPlays:readonly (readonly (readonly string[])[])[]=[
  [[],[],['wolf'],['wolf']],
  [[],['night_cat','night_cat'],[],[],
    ['arena_berserker'],['arena_master'],['ogre']],
  [[],['wolf']],
  [[],[],['recruit','knife_juggler'],['reef_scout','reef_scout','night_cat','night_cat'],[titan]],
  [[],['river_lizard'],['wolf'],['flame_sphere'],['snow_brute'],['snow_brute'],['flame_sphere'],['ogre'],['ogre']],
];

export function tutorialOpponentAction(state:GameState,index:number):Action{
  const turn=Math.ceil(state.turn/2);
  const enemy=state.players[1];
  const legal=candidates(state,1);
  const aimsAtPlayer=(action:Action)=>'target' in action&&action.target?.kind==='hero'&&action.target.player===0;
  // Living threats attack before new cards are played. Legal attacks still obey taunt.
  const taunts=state.players[0].board.filter(unit=>unit.keywords?.includes('taunt')&&!unit.keywords.includes('stealth'));
  const attacks=legal.filter(action=>(action.type==='attack'||action.type==='heroAttack')&&
    (taunts.length===0||taunts.some(unit=>action.target.kind==='minion'&&unit.instanceId===action.target.instanceId)));
  const attack=attacks.find(aimsAtPlayer)??attacks[0];
  if(attack)return attack;
  const script=index===3&&turn===4&&!enemy.board.some(unit=>unit.cardId==='knife_juggler')
    ? [] : opponentPlays[index][turn-1]??[];
  const occurrences=new Map<string,number>();
  for(const id of script){
    const count=(occurrences.get(id)??0)+1;
    occurrences.set(id,count);
    const alreadyPlayed=state.history.filter(event=>event.turn===state.turn&&event.player===1&&event.message===state.catalog[id].name+' 사용').length;
    if(alreadyPlayed>=count)continue;
    const plays=legal.filter(action=>action.type==='playCard'&&enemy.hand.some(card=>card.instanceId===action.instanceId&&card.cardId===id));
    const play=plays.find(aimsAtPlayer)??plays[0];
    if(play)return play;
  }
  if(index===4&&turn>=9){
    const power=legal.find(action=>action.type==='heroPower'&&aimsAtPlayer(action));
    if(power)return power;
  }
  return {type:'endTurn'};
}

export function tutorialRoom(state:GameState,code:string,animation?:RoomView['animation']):RoomView{
  return {code,seat:0,mode:'bot',botEngine:'device',animationSpeed:'normal',opponentConnected:true,status:state.phase==='finished'?'finished':'playing',state:getPlayerView(state,0),animation};
}
export function tutorialMove(state:GameState,actor:PlayerId,action:Action,code:string){
  const record=recordBattlePresentation(state,code);
  const next=action.type==='mulligan'&&actor===0&&state.players[0].hand.some(card=>card.cardId==='arcane_golem')
    ? tutorialMulligan(state,action,record)
    : applyAction(state,actor,action,{visualEvent:record.visualEvent,visualFrame:record.visualFrame});
  const {events,presentation}=record.finish(next);
  return {state:next,room:tutorialRoom(next,code,describeAcceptedAction(state,next,actor,action,events,presentation))};
}
