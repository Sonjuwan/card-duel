import {countDeckCards} from './engine/src/engine.ts';
import {boardReservations} from './engine/src/pirate-trial.ts';
import type {
  CardInstance, DeckRemaining, BattleVisualEvent, BattleVisualObservation, BattleVisualSource, GameState, Minion,
  PlayerId, PublicPlayer, RuntimeOptions,
} from './engine/src/index.ts';

type PublicBoard = {
  board?: Minion[];
  hero?: Pick<PublicPlayer,'health'|'armor'|'heroPowerUsed'|'heroAttack'|'heroImmuneThisTurn'|'heroFrozenThroughTurn'|'heroForm'|'maxHealth'|'weapon'|'mana'|'maxMana'|'lockedMana'|'pendingOverload'>;
  secretCount?: number;
  boardReservations?: PublicPlayer['boardReservations'];
};
export interface PresentationStep {
  id: number;
  cause?: number;
  simultaneous?: number;
  event: BattleVisualObservation;
  change?: [PublicBoard, PublicBoard];
  draw?: {batch:number;deckCount:number;handCount:number};
}
export interface BattlePresentation {
  match: string;
  actionId: string;
  beforeRevision: number;
  afterRevision: number;
  complete: boolean;
  steps: PresentationStep[];
  ownDrawHands?: Record<number,CardInstance[]>;
  ownDeckRemaining?: Record<number,DeckRemaining>;
}

function boardFace(m:Minion):Minion {
  const {instanceId,cardId,attack,health,maxHealth,attacksRemaining,attacksMadeThisTurn,summonedTurn,
    silenced,frozenThroughTurn,immuneThisTurn,temporaryCharge,bonusSpellDamage,auraAttack,auraHealth}=m;
  return {instanceId,cardId,attack,health,maxHealth,attacksRemaining,attacksMadeThisTurn,summonedTurn,
    silenced,frozenThroughTurn,immuneThisTurn,temporaryCharge,bonusSpellDamage,auraAttack,auraHealth,
    keywords:m.keywords?[...m.keywords]:undefined};
}

function publicBoard(s:GameState,side:PlayerId):Required<PublicBoard>{
  const {board,health,armor,heroPowerUsed,heroAttack,heroImmuneThisTurn,heroFrozenThroughTurn,heroForm,maxHealth,weapon,secrets,mana,maxMana,lockedMana,pendingOverload}=s.players[side];
  return {board:board.map(boardFace),hero:{health,armor,heroPowerUsed,heroAttack,heroImmuneThisTurn,heroFrozenThroughTurn,heroForm,maxHealth,mana,maxMana,lockedMana,pendingOverload,
    weapon:weapon?{attack:weapon.attack,durability:weapon.durability,cardId:weapon.cardId}:null},secretCount:secrets.length,boardReservations:boardReservations(s,side)};
}

const limit=192;
type PrivateSteps=Pick<BattlePresentation,'ownDrawHands'|'ownDeckRemaining'>;
const privateSteps=new WeakMap<BattlePresentation,[PrivateSteps,PrivateSteps]>();

export function presentationForSeat(presentation:BattlePresentation|undefined,seat:PlayerId){
  if(!presentation)return undefined;
  const own=privateSteps.get(presentation)?.[seat];
  return own?{...presentation,...own}:presentation;
}

/** Capture only board faces and public hero values. Neither history strings nor
 * the authoritative deck, hand, RNG or unresolved secret identities enter the record. */
export function recordBattlePresentation(before:GameState,match:string){
  let last=[publicBoard(before,0),publicBoard(before,1)] as const;
  const known=new Map(last.flatMap(frame=>frame.board).map(m=>[m.instanceId,new Set([m.cardId])]));
  const steps:PresentationStep[]=[],events:BattleVisualEvent[]=[],causes:number[]=[];
  const hands:[Record<number,CardInstance[]>,Record<number,CardInstance[]>]=[{},{}];
  const decks:[Record<number,DeckRemaining>,Record<number,DeckRemaining>]=[{},{}];
  const remaining=[countDeckCards(before.players[0].deck),countDeckCards(before.players[1].deck)];
  let complete=true,contact:number|undefined,batch=0;
  const publicSource=(source:BattleVisualSource):BattleVisualSource=>
    source.kind==='minion'&&!known.get(source.instanceId)?.has(source.cardId)?{kind:'anonymous',side:source.side}:source;
  const visualFrame:NonNullable<RuntimeOptions['visualFrame']>=(event,state)=>{
    if(!complete)return;
    if(steps.length>=limit){complete=false;return;}
    try{
      const next=[publicBoard(state,0),publicBoard(state,1)] as const;
      const change:[PublicBoard,PublicBoard]=[{},{}];
      for(const side of [0,1] as const){
        const old=last[side],now=next[side];
        if(JSON.stringify(old.board)!==JSON.stringify(now.board))change[side].board=now.board;
        if(JSON.stringify(old.hero)!==JSON.stringify(now.hero))change[side].hero=now.hero;
        if(old.secretCount!==now.secretCount)change[side].secretCount=now.secretCount;
        if(JSON.stringify(old.boardReservations)!==JSON.stringify(now.boardReservations))change[side].boardReservations=now.boardReservations;
        for(const m of now.board){
          const faces=known.get(m.instanceId)??new Set<string>();
          faces.add(m.cardId);
          known.set(m.instanceId,faces);
        }
      }
      if('target' in event&&event.target.kind==='minion'&&!known.has(event.target.instanceId)){
        complete=false;
        return;
      }
      if(event.kind==='causeOpened')event={...event,source:publicSource(event.source)};
      const changed=change.some(p=>Object.keys(p).length>0);
      if(event.kind==='effectSettled'){batch++;if(!changed)return;}
      if(event.kind==='causeOpened'||event.kind==='causeClosed')batch++;
      if(event.kind==='combat')contact=steps.length;
      const id=steps.length;
      let draw:PresentationStep['draw'];
      for(const side of [0,1] as const){
        const next=countDeckCards(state.players[side].deck);
        if(JSON.stringify(next)!==JSON.stringify(remaining[side])){
          decks[side][id]=next;remaining[side]=next;
        }
      }
      if(event.kind==='draw'){
        const player=state.players[event.side];
        draw={batch,deckCount:player.deck.length,handCount:player.hand.length};
        hands[event.side][id]=structuredClone(player.hand);
      }
      steps.push({id,draw,cause:causes.at(-1),simultaneous:causes.length===0&&['damage','shield','prevented'].includes(event.kind)?contact:undefined,event,...(changed?{change}:{})});
      if(event.kind==='combatResolved')contact=undefined;
      if(event.kind==='causeOpened')causes.push(id);
      else if(event.kind==='causeClosed'&&causes.pop()===undefined)complete=false;
      last=next;
    }catch{complete=false;}
  };
  const visualEvent:NonNullable<RuntimeOptions['visualEvent']>=event=>{
    if(events.length<limit)events.push(event);
  };
  return {visualFrame,visualEvent,finish(after:GameState){
    const valid=complete&&causes.length===0&&contact===undefined;
    const presentation:BattlePresentation={match,actionId:match+':'+after.revision,beforeRevision:before.revision,
      afterRevision:after.revision,complete:valid,steps:valid?steps:[]};
    const own=(side:PlayerId):PrivateSteps=>({
      ...(Object.keys(hands[side]).length?{ownDrawHands:hands[side]}:{}),
      ...(Object.keys(decks[side]).length?{ownDeckRemaining:decks[side]}:{}),
    });
    if(valid)privateSteps.set(presentation,[own(0),own(1)]);
    return {events:valid?events:undefined,presentation};
  }};
}
