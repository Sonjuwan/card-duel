import {recordBattlePresentation} from '../../../packages/battle-presentation.ts';
import {describeAcceptedAction} from '../../../packages/battle-animation.ts';
import type {RoomView} from '../../../packages/protocol.ts';
import {applyAction,candidates,createGame,getPlayerView,rankBotActions,RuleError} from '../../../packages/engine/src/index.ts';
import type {Action,Catalog,Deck,GameState,HeroClass,PlayerId} from '../../../packages/engine/src/index.ts';
import {basicDeck} from '../../../packages/basic-decks.ts';

const cards=(list:string)=>list.split(' ');
const pairs=(list:string[])=>list.flatMap(id=>[id,id]);
const common=cards('reef_scout river_lizard wolf snow_brute ogre recruit frost_guard iron_bear archer reef_guard wild_boar reef_charger citadel_knight junior_inventor port_guard');
const spell=cards('reef_scout river_lizard wolf snow_brute ogre frost_guard archer reef_guard junior_inventor ice_shard flame_sphere arcane_notes mana_burst sheep_hex iron_bear');
const skills=spell.map(id=>({wolf:'reef_charger',junior_inventor:'citadel_knight',sheep_hex:'wild_boar'})[id]??id);
const knightDeck=[...pairs(cards('starlight_barrage mirage_patrol ice_shard arcane_notes flame_sphere sheep_hex flame_tide reef_scout river_lizard reef_guard tower_mage iron_bear cave_mage citadel_knight')),'ogre','ice_barrier'];

const militia=pairs(cards('young_hawk deckhand harsh_sergeant night_cat courier silent_owl pack_wolf scarred_rager harvest_golem jungle_cat wind_farseer iron_dwarf weapon_smith moon_priestess frost_elemental'));
const finalDeck=pairs(cards('reef_scout archer river_lizard wolf ice_shard mana_burst frost_guard iron_bear arcane_notes citadel_knight ice_barrier flame_sphere sheep_hex ogre flame_tide'));

interface Encounter {
  title:string;
  location:string;
  opponent:string;
  hero:HeroClass;
  health:number;
  enemyDeck?:string[];
  normalMulligan?:boolean;
  fallbackLevel?:1|2|3;
  playerDeck:string[];
  hand:string[];
  draw:string[];
  enemyHand:string[];
  enemyDraw:string[];
  script:string[][];
  intro:string;
  win:string;
}
export const encounters: readonly Encounter[]=[
  {title:'모험가의 첫걸음',location:'모험가 마을 훈련장',opponent:'훈련 교관',hero:'warrior',health:10,playerDeck:pairs(common),
    hand:cards('reef_scout river_lizard ogre'),draw:cards('snow_brute wolf reef_scout snow_brute iron_bear ogre'),
    enemyHand:cards('river_lizard wolf snow_brute ogre'),enemyDraw:cards('reef_scout river_lizard wolf snow_brute iron_bear ogre'),
    script:[[],[],[],['river_lizard']],intro:'모험을 떠나기 전에 네 실력을 한번 보여주겠나?',win:'좋아! 이제 첫 모험을 떠날 준비가 되었군.'},
  {title:'숲속의 습격',location:'마을 밖 숲길',opponent:'숲의 약탈자',hero:'rogue',health:15,playerDeck:pairs(spell),
    hand:cards('reef_scout river_lizard ice_shard'),draw:cards('ogre wolf reef_scout flame_sphere arcane_notes flame_sphere'),
    enemyHand:cards('reef_scout river_lizard wolf snow_brute'),enemyDraw:cards('ogre wolf reef_scout snow_brute iron_bear port_guard'),
    script:[['reef_scout'],['river_lizard'],['wolf'],['snow_brute']],intro:'이 길을 지나려면 가진 것을 전부 내놓아야 할 거다!',win:'제법이군… 이번에는 네가 이겼다.'},
  {title:'변경의 관문',location:'왕국 관문',opponent:'관문의 수호자',hero:'paladin',health:20,playerDeck:pairs(skills),
    hand:cards('reef_scout river_lizard archer'),draw:cards('citadel_knight frost_guard reef_charger mana_burst wild_boar flame_sphere'),
    enemyHand:cards('frost_guard reef_guard reef_scout snow_brute'),enemyDraw:cards('ogre river_lizard reef_scout snow_brute iron_bear reef_guard'),
    script:[[],['frost_guard'],['reef_guard','reef_scout'],['river_lizard'],['iron_bear']],intro:'왕국에 들어가려면 네가 어떤 모험가인지 증명해 보아라.',win:'훌륭하다. 이제 왕국으로 들어갈 자격이 있다.'},
  {title:'기사단의 시험',location:'왕국 기사단 경기장',opponent:'왕국의 정예 기사',hero:'warrior',health:30,playerDeck:knightDeck,normalMulligan:true,
    hand:cards('river_lizard ice_shard ice_barrier ogre'),draw:[],
    enemyHand:cards('iron_axe river_lizard ogre'),enemyDraw:['recruit'],script:[['recruit'],['iron_axe']],
    intro:'첫 손패를 살펴봐. 무기를 든 상대는 직접 공격할 수 있네.',win:'무기와 비밀을 잘 읽었군. 이제 길목을 지켜보게.'},
  {title:'갈림길의 매복',location:'초원의 갈림길',opponent:'길목의 습격대',hero:'hunter',health:21,playerDeck:finalDeck,enemyDeck:militia,fallbackLevel:2,
    hand:cards('reef_scout river_lizard mana_burst'),draw:cards('ice_shard iron_bear flame_sphere mana_burst citadel_knight arcane_notes flame_tide'),
    enemyHand:cards('young_hawk deckhand night_cat courier'),enemyDraw:cards('harsh_sergeant silent_owl harvest_golem iron_dwarf weapon_smith frost_elemental'),
    script:[['young_hawk'],['deckhand','night_cat'],['courier','harsh_sergeant'],['harvest_golem','harsh_sergeant'],['iron_dwarf']],
    intro:'길목 양쪽에 습격대가 숨어 있어. 한데 모이는 순간을 노려.',win:'한 번의 주문으로 전열을 걷어냈군.'},
  {title:'첫 여정의 관문',location:'변경 수비대 시험장',opponent:'변경 수비대장',hero:'warrior',health:25,playerDeck:finalDeck,normalMulligan:true,fallbackLevel:3,
    hand:cards('reef_scout river_lizard ice_shard ogre'),draw:cards('iron_bear flame_sphere arcane_notes citadel_knight ice_barrier sheep_hex flame_tide'),
    enemyHand:cards('recruit iron_axe vanguard_elite'),enemyDraw:cards('river_lizard reef_guard iron_bear charge_officer ogre'),
    script:[['recruit'],['iron_axe'],['iron_bear'],['vanguard_elite'],['citadel_knight','reef_guard']],
    intro:'수비대를 뚫고 마지막 승리를 가져오게. 서두를 때와 버틸 때를 가려야 하네.',win:'첫 여정을 마쳤군. 이제 여명의 길목으로 가 보게.'},
];

export function startTutorialBattle(index:number,catalog:Catalog){
  const match=encounters[index];
  const opponent:Deck={heroClass:match.hero,cards:match.enemyDeck??(match.normalMulligan?basicDeck(catalog,match.hero).cards:pairs(common))};
  let state=createGame(catalog,[{heroClass:'mage',cards:match.playerDeck},opponent],{
    seed:35800+index,firstPlayer:match.normalMulligan?1:0,
    seats:[{openingOrder:[...match.hand,...match.draw]},
      {startingHealth:match.health,openingOrder:[...match.enemyHand,...match.enemyDraw]}],
  });
  state=applyAction(state,1,{type:'mulligan',replace:[]});
  return match.normalMulligan?state:applyAction(state,0,{type:'mulligan',replace:[]});
}

export function tutorialOpponentAction(state:GameState,index:number):Action{
  const match=encounters[index];
  const scripted=match.script[Math.ceil(state.turn/2)-1];
  const end:Action={type:'endTurn'};
  if(index===0&&scripted?.length===0)return end;
  const legal=candidates(state,1);
  const inHand=(action:Action)=>action.type==='playCard'
    ?state.players[1].hand.find(card=>card.instanceId===action.instanceId)?.cardId:undefined;
  const choices:Action[]=[];
  if(state.pendingChoice)choices.push(...legal);
  else if(!scripted&&index!==0)choices.push(...rankBotActions(getPlayerView(state,1),state.catalog,1,match.fallbackLevel??1));
  else{
    for(const id of scripted??[]){
      const played=state.history.some(entry=>entry.turn===state.turn&&entry.player===1&&entry.message===state.catalog[id].name+' 사용');
      if(!played)choices.push(...legal.filter(action=>inHand(action)===id));
    }
    if(!scripted)choices.push(...legal.filter(action=>{
      const id=inHand(action);
      return id&&state.catalog[id].kind==='minion'&&state.catalog[id].cost<=3;
    }));
    const attacks=legal.filter(action=>action.type==='attack'||action.type==='heroAttack');
    choices.push(...attacks.filter(action=>action.target.kind==='hero'),...attacks.filter(action=>action.target.kind!=='hero'));
  }
  for(const action of choices){
    try{applyAction(state,1,action);return action;}
    catch(e){if(!(e instanceof RuleError))throw e;}
  }
  return end;
}

export function tutorialRoom(state:GameState,code:string,animation?:RoomView['animation']):RoomView{
  return {code,seat:0,mode:'bot',botEngine:'device',animationSpeed:'normal',opponentConnected:true,status:state.phase==='finished'?'finished':'playing',state:getPlayerView(state,0),animation};
}
export function tutorialMove(state:GameState,actor:PlayerId,action:Action,code:string){
  const record=recordBattlePresentation(state,code);
  const next=applyAction(state,actor,action,{visualEvent:record.visualEvent,visualFrame:record.visualFrame});
  const {events,presentation}=record.finish(next);
  return {state:next,room:tutorialRoom(next,code,describeAcceptedAction(state,next,actor,action,events,presentation))};
}
