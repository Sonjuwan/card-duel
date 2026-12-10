import {CardStore} from '../server/card-store.ts';
import {basicDeck} from '../../packages/basic-decks.ts';
import {collectionRegions} from '../../packages/campaign/dec10-encounters.ts';
import {beginRegionalSearch,newRegionalProgress,regionalDeck,regionalDistribution,regionalOpponents,regionalRarities,settleRegionalBattle} from '../../packages/campaign/regional-adventure.ts';
import type {RegionalEncounter,RegionalProgress} from '../../packages/campaign/regional-adventure.ts';
import {applyAction,createGame,getPlayerView,rankBotActions} from '../../packages/engine/src/index.ts';
import type {Deck,GameState,PlayerId} from '../../packages/engine/src/index.ts';

const {catalog}=new CardStore().read('v0.36.0.json');
const player=basicDeck(catalog,'mage');
const difficulty=15,nodeLimit=18,turnCap=55;
function random(seed:number){
  return (upper:number)=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return Math.floor(seed*upper/0x100000000);
  };
}
function match(encounter:RegionalEncounter,opponent:Deck,seed:number,opponentSeat:PlayerId,firstPlayer:PlayerId){
  const playerSeat=(1-opponentSeat) as PlayerId;
  const featured={featuredOpeningCard:encounter.featuredCardId};
  let state=createGame(catalog,opponentSeat===0?[opponent,player]:[player,opponent],{
    seed,firstPlayer,seats:opponentSeat===0?[featured,{}]:[{},featured],
  });
  const regionalCards=Object.values(collectionRegions.find(r=>r.id===encounter.regionId)!.slots).flat();
  const history=new Set<string>();
  const choose=(actor:PlayerId)=>rankBotActions(getPlayerView(state,actor),catalog,actor,difficulty,{nodeLimit,responseLimit:0})[0];
  for(const seat of [0,1] as const)state=applyAction(state,seat,choose(seat));
  let actions=0;
  while(state.phase!=='finished'&&state.turn<=turnCap&&actions<800){
    const actor=state.activePlayer,move=choose(actor);
    const played=move.type==='playCard'&&actor===opponentSeat?state.players[actor].hand.find(c=>c.instanceId===move.instanceId):undefined;
    state=applyAction(state,actor,move);
    if(played)history.add(played.cardId);
    actions++;
  }
  const result=state.phase==='finished'?{phase:state.phase,reason:state.reason,winner:state.winner===null?null:state.winner===playerSeat?0:1}:null;
  return {result:result as Pick<GameState,'phase'|'reason'|'winner'>|null,turn:state.turn,actions,
    featuredPlayed:history.has(encounter.featuredCardId),
    otherRegionalPlayed:regionalCards.some(id=>id!==encounter.featuredCardId&&history.has(id))};
}
const reportStart=performance.now();
if(process.argv.includes('--progression')){
  const runs=[];
  for(const seed of [37122,61239,81131,98819]){
    const draw=random(seed);
    const region:string=collectionRegions[runs.length].id;
    let progress=newRegionalProgress();
    const games=[];
    let firstLegendaryMeeting,firstLegendaryWin,firstEpicMeeting,firstEpicWin;
    const t0=performance.now();
    for(let game=1;game<=30&&!firstLegendaryWin;game++){
      const wins=progress.collected.length;
      progress=beginRegionalSearch(progress,region,player,catalog,{
        id:seed+'-'+game,seed:draw(1<<30),now:(game-1)*300000,draw,
      });
      const ticket=progress.active!;
      const encounter=regionalOpponents.find(e=>e.id===ticket.encounterId)!;
      const points={game,winsBefore:wins,minimumElapsedMs:ticket.searchedAt};
      if(encounter.rarity==='epic'||encounter.rarity==='legendary')firstEpicMeeting??=points;
      if(encounter.rarity==='legendary')firstLegendaryMeeting??=points;
      const fight=match(encounter,ticket.opponentDeck,ticket.seed,1,game%2===0?0:1);
      // Incomplete benchmarks are excluded from wins and XP.
      const settlement=settleRegionalBattle(progress,ticket.id,fight.result??{phase:'finished',reason:'turnLimit',winner:null},catalog);
      if(settlement.commonCard){
        if(encounter.rarity==='epic'||encounter.rarity==='legendary')firstEpicWin??={game,win:wins+1,turn:fight.turn};
        if(encounter.rarity==='legendary')firstLegendaryWin??={game,win:wins+1,turn:fight.turn};
      }
      progress=settlement.progress;
      games.push({game,rarity:encounter.rarity,encounterId:encounter.id,receipt:settlement.commonCard??null,...fight});
    }
    runs.push({region,seed,games,firstEpicMeeting,firstEpicWin,firstLegendaryMeeting,firstLegendaryWin,
      wins:progress.collected.length,measuredComputeMs:performance.now()-t0});
  }
  const allWinsDistribution=(condition:'epic'|'legendary')=>{
    const region=collectionRegions[0];
    const entries=regionalOpponents.filter(e=>e.regionId===region.id);
    const odds=new Map<number,number>();
    function visit(p:RegionalProgress,weight:number){
      const wins=p.collected.length;
      if(entries.some(e=>p.collected.includes(e.rewardCardId)&&(e.rarity===condition||condition==='epic'&&e.rarity==='legendary'))){
        odds.set(wins,(odds.get(wins)??0)+weight);return;
      }
      const policy=regionalDistribution(p,region.id);
      for(const row of policy.rows)if(row.chance){
        const encounter=row.pool[0];
        visit({...p,collected:[...p.collected,encounter.rewardCardId],regionWins:{[region.id]:wins+1}},weight*row.chance/10000);
      }
    }
    visit(newRegionalProgress(),1);
    return {mean:[...odds].reduce((sum,[win,chance])=>sum+win*chance,0),rounds:Object.fromEntries(odds)};
  };
  console.log(JSON.stringify({difficulty,nodeLimit,turnCap,runs,elapsedMs:performance.now()-reportStart,
    allWins:{epic:allWinsDistribution('epic'),legendary:allWinsDistribution('legendary')}},null,2));
}else{
  const rows=regionalOpponents.flatMap(e=>{
    const opponent=regionalDeck(e,catalog),seed=31847+collectionRegions.findIndex(r=>r.id===e.regionId)*2029;
    return ([0,1] as const).map(seat=>({regionId:e.regionId,encounterId:e.id,rarity:e.rarity,opponentSeat:seat,seed,...match(e,opponent,seed,seat,0)}));
  });
  const table=collectionRegions.map(region=>{
    const tiers=regionalRarities.map(rarity=>{
      const all=rows.filter(r=>r.regionId===region.id&&r.rarity===rarity);
      const done=all.filter(row=>row.result);
      const points=done.reduce((sum,row)=>sum+(row.result!.winner===1?1:row.result!.winner===null?.5:0),0);
      return {rarity,matches:all.length,completed:done.length,opponentScore:points/done.length};
    });
    const reversals=tiers.slice(1).flatMap((next,i)=>next.opponentScore<tiers[i].opponentScore?[[tiers[i].rarity,next.rarity]]:[]);
    return {id:region.id,tiers,reversals};
  });
  console.log(JSON.stringify({difficulty,nodeLimit,turnCap,player,elapsedMs:performance.now()-reportStart,table,rows},null,2));
}
