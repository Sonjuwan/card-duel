import {presentationForSeat,recordBattlePresentation} from '../../../packages/battle-presentation.ts';
import {describeAcceptedAction} from '../../../packages/battle-animation.ts';
import type {RoomView} from '../../../packages/protocol.ts';
import {applyAction,candidates,createGame,getPlayerView,rankBotActions} from '../../../packages/engine/src/index.ts';
import type {Action,Catalog,GameState,HeroClass,PlayerId} from '../../../packages/engine/src/index.ts';
import {basicDeck} from '../../../packages/basic-decks.ts';
import {NEUTRAL_RESTORATION_CARD_HASH,savedBattleCatalog} from './saved-battle-catalog.ts';
import manifest from '../../../data/tutorial/d179.json' with {type:'json'};

const titan='tutorial_training_titan';
const filler='tutorial_blank_spell';
const roadblock='tutorial_roadblock';
const gateGuard='tutorial_gate_guard',growingGuard='tutorial_growing_guard',lateGiant='tutorial_late_giant';
const reinforcement='tutorial_reinforcement';
export function tutorialCatalog(catalog:Catalog,legacy=false,previousMissiles=false):Catalog{
  // Restore the practice card only for an in-progress pre-revision match.
  const practiceMissiles=previousMissiles?savedBattleCatalog(catalog,NEUTRAL_RESTORATION_CARD_HASH).starlight_barrage:undefined;
  return {...catalog,
    ...(practiceMissiles?{[practiceMissiles.id]:practiceMissiles}:{}),
    [gateGuard]:{id:gateGuard,name:'관문의 방패병',class:'neutral',cost:1,rarity:'basic',kind:'minion',
      collectible:false,tribe:'none',attack:3,health:3,description:'도발.',keywords:['taunt']},
    [growingGuard]:{id:growingGuard,name:'성장하는 수호자',class:'neutral',cost:2,rarity:'basic',kind:'minion',
      collectible:false,tribe:'none',attack:3,health:3,description:'내 턴이 시작될 때 +7/+7을 얻습니다.',
      startTurn:[{kind:'buff',target:'self',attack:7,health:7}]},
    [lateGiant]:{id:lateGiant,name:'관문의 거인',class:'neutral',cost:5,rarity:'basic',kind:'minion',
      collectible:false,tribe:'none',attack:8,health:8,description:''},
    [roadblock]:{id:roadblock,name:'길목의 방패병',class:'neutral',cost:1,rarity:'basic',kind:'minion',
      collectible:false,tribe:'none',attack:4,health:3,description:'도발.',keywords:['taunt']},
    [reinforcement]:{id:reinforcement,name:'길목의 증원',class:'neutral',cost:2,rarity:'basic',kind:'minion',
      collectible:false,tribe:'none',attack:2,health:2,description:''},
    [filler]:{id:filler,name:'빈 연습 주문',class:'neutral',cost:legacy?0:10,rarity:'basic',
    kind:'spell',collectible:false,description:'이 카드는 아무런 효과가 없습니다.',effects:[{kind:'noEffect'}]},[titan]:{id:titan,name:'훈련용 거인',class:'neutral',cost:5,rarity:'basic',
    kind:'minion',tribe:'none',attack:10,health:10,collectible:false,description:'효과 없음.'}};
}
const scenes=[
  {location:'모험가 마을 훈련장',intro:'하수인을 내고 두 번 공격해 보세요.',win:'하수인을 제때 내고 공격해 승리했습니다.'},
  {location:'마을 밖 숲길',intro:'적의 위협에 맞춰 제거 수단을 골라 보세요.',win:'위협에 맞는 주문으로 전장을 지켰습니다.'},
  {location:'초원의 갈림길',intro:'',win:'동전으로 위협을 막고 돌진으로 전투를 마쳤습니다.'},
  {location:'왕국 관문',intro:'도발 뒤의 위협과 상대 영웅의 생명력을 살펴보세요.',win:'두 턴에 걸쳐 마무리했습니다.'},
  {location:'변경 수비대 시험장',intro:'무기로 위협을 정리해 비늘 견습룡을 지키세요.',win:'무기 실습을 마쳤습니다. 다음은 시작 카드 교체와 자유 경기입니다.'},
  {location:'모험가 마을 연습장',intro:'',win:'시작 카드를 고르고 자유 경기에서 승리했습니다.'},
];
export const encounters=manifest.encounters.map((entry,index)=>({...entry,...scenes[index],opponent:'훈련 교관'}));

export function startTutorialBattle(index:number,catalog:Catalog){
  const match=encounters[index];
  if(index===5){
    const [player,opponent]=match.seats;
    const deck=basicDeck(catalog,'mage'),prefix=[...player.opening,...player.draws,'swift_horse','mana_burst'];
    // Remove the ordered cards from the base list before adding them back at the front.
    const remaining=[...deck.cards];
    for(const id of prefix){
      const found=remaining.indexOf(id);
      if(found>=0)remaining.splice(found,1);
    }
    const baseOpponent=basicDeck(catalog,'warrior');
    const opponentDeck={...baseOpponent,cards:['wolf',...baseOpponent.cards.slice(0,29)]};
    const state=createGame(tutorialCatalog(catalog),[
      {...deck,cards:[...prefix,...remaining].slice(0,30)},opponentDeck,
    ],{seed:36805,firstPlayer:0,seats:[
      {startingHealth:player.health,openingOrder:prefix,skipDrawRounds:[1]},
      {disableHeroPower:true,startingHealth:opponent.health,openingOrder:['recruit','wolf']},
    ]});
    return applyAction(state,1,{type:'mulligan',replace:[]});
  }
  const practice={exclusiveDeckIds:[filler],practiceFiller:filler};
  const decks=match.seats.map(seat=>{
    const cards=[...seat.opening,...seat.draws,...seat.remaining];
    while(cards.length<30)cards.push(filler);
    return {heroClass:seat.hero as HeroClass,cards};
  });
  const lessonOne={...practice,disableHeroPower:true as const};
  let state=createGame(tutorialCatalog(catalog),[decks[0],decks[1]],{
    seed:36800+index,firstPlayer:index===2?0:1,
    seats:[
      {startingHealth:match.seats[0].health,openingOrder:[...match.seats[0].opening,...match.seats[0].draws],
        ...(index===0?{...lessonOne,openingHandSize:0,skipOpeningCoin:true,skipDrawRounds:[2,3]}:index===1?{...practice,skipOpeningCoin:true,skipDrawRounds:[1,2,3,4,5]}:index===2?{...practice,openingHandSize:0,disableHeroPower:true as const}:index===3?{...practice,openingHandSize:2,skipOpeningCoin:true,skipDrawRounds:[2,4,5,6]}:index===4?{...practice,openingHandSize:2,skipOpeningCoin:true,skipDrawRounds:[1]}:practice)},
      {disableHeroPower:true,startingHealth:match.seats[1].health,openingOrder:[...match.seats[1].opening,...match.seats[1].draws],
        ...(index===0?{...lessonOne,openingHandSize:2,skipDrawRounds:[1,2,3]}:index===2?{...practice,openingHandSize:3,skipOpeningCoin:true as const,exclusiveDeckIds:[filler,roadblock,reinforcement]}:index===3?{...practice,exclusiveDeckIds:[filler,gateGuard,growingGuard,lateGiant]}:practice)},
    ],
  });
  state=applyAction(state,1,{type:'mulligan',replace:[]});
  state=applyAction(state,0,{type:'mulligan',replace:[]});
  if(index===2)state.players[0].hand.unshift({instanceId:'c'+state.nextId++,cardId:'__coin'});
  return state;
}

/** Preserve the board and progress when resuming a lesson from before the instructor update. */
export function restoreTutorialInstructor(state:GameState,index:number):GameState{
  const enemy=state.players[1];
  const oldSecond=index===1&&state.phase!=='finished'&&enemy.maxHealth===16;
  if(enemy.heroPowerDisabled&&!oldSecond)return state;
  const instructor={...enemy,heroPowerDisabled:true as const};
  if(oldSecond){
    const maximum=encounters[1].seats[1].health;
    if(state.turn<=12)instructor.health+=maximum-16;
    instructor.maxHealth=maximum;
    const update=(card:typeof enemy.hand[number])=>card.cardId==='ogre'?{...card,cardId:'archer'}:card;
    instructor.hand=enemy.hand.map(update);
    instructor.deck=enemy.deck.map(update);
  }
  return {...state,players:[state.players[0],instructor]};
}

const opponentPlays:readonly (readonly (readonly string[])[])[]=[
  [[],[],['wolf'],['wolf']],
  [[],['night_cat','night_cat'],[],[],
    ['arena_berserker'],['arena_master'],['ogre']],
  [[roadblock],[reinforcement],['swift_horse']],
  [[],[],['recruit','knife_juggler'],['reef_scout','reef_scout','night_cat','night_cat'],[titan]],
  [[],['river_lizard'],['wolf'],['flame_sphere'],['snow_brute'],['snow_brute'],['flame_sphere'],['ogre'],['ogre']],
];

export function tutorialOpponentAction(state:GameState,index:number,legacy=false):Action{
  const turn=Math.ceil(state.turn/2);
  const enemy=state.players[1];
  const legal=candidates(state,1);
  if(index===5){
    if(!legacy&&turn<=3){
      if(turn===3)for(const id of ['recruit','wolf']){
        const card=enemy.hand.find(card=>card.cardId===id);
        const play=legal.find(action=>action.type==='playCard'&&action.instanceId===card?.instanceId);
        if(play)return play;
      }
      return {type:'endTurn'};
    }
    return rankBotActions(getPlayerView(state,1),state.catalog,1,1)[0]??{type:'endTurn'};
  }
  const aimsAtPlayer=(action:Action)=>'target' in action&&action.target?.kind==='hero'&&action.target.player===0;
  // Living threats attack before new cards are played. Legal attacks still obey taunt.
  const taunts=state.players[0].board.filter(unit=>unit.keywords?.includes('taunt')&&!unit.keywords.includes('stealth'));
  const attacks=legal.filter(action=>(action.type==='attack'||action.type==='heroAttack')&&
    (taunts.length===0||taunts.some(unit=>action.target.kind==='minion'&&unit.instanceId===action.target.instanceId)));
  const attack=attacks.find(aimsAtPlayer)??attacks[0];
  if(attack)return attack;
  if(index===1&&turn===6&&state.players[0].health+state.players[0].armor===1){
    const archer=enemy.hand.find(card=>card.cardId==='archer');
    const lethal=legal.find(action=>action.type==='playCard'&&action.instanceId===archer?.instanceId&&aimsAtPlayer(action));
    if(lethal)return lethal;
  }
  // Saved lesson-four games from the previous release keep their original opponents.
  const revisedFourth=index===3&&state.players[0].skipOpeningCoin;
  const script=index===1&&!legacy&&turn===7?['flame_tide','molten_giant']:revisedFourth
    ? (turn===3?[gateGuard,growingGuard]:turn===5?[lateGiant]:turn===6?['archer']:[])
    : index===3&&turn===4&&!enemy.board.some(unit=>unit.cardId==='knife_juggler')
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
  return {type:'endTurn'};
}

export function tutorialRoom(state:GameState,code:string,animation?:RoomView['animation']):RoomView{
  return {code,seat:0,mode:'bot',botEngine:'device',animationSpeed:'normal',opponentConnected:true,status:state.phase==='finished'?'finished':'playing',state:getPlayerView(state,0),animation};
}
export function tutorialMove(state:GameState,actor:PlayerId,action:Action,code:string,legacy=false){
  const record=recordBattlePresentation(state,code);
  const next=applyAction(state,actor,action,{visualEvent:record.visualEvent,visualFrame:record.visualFrame});
  if(!legacy&&code==='TUTORIAL-5'&&actor===0&&action.type==='mulligan'){
    // Only the tutorial deck is ordered; the engine still validates and applies
    // every exchange. Reserve Arcane Explosion for the third actual draw.
    const deck=next.players[0].deck;
    const index=deck.findIndex(card=>card.cardId==='mana_burst');
    if(index>=0)deck.splice(2,0,...deck.splice(index,1));
  }
  const {events,presentation}=record.finish(next);
  return {state:next,room:tutorialRoom(next,code,describeAcceptedAction(state,next,actor,action,events,presentationForSeat(presentation,0)))};
}
