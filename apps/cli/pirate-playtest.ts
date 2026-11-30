import { createInterface } from 'node:readline/promises';
import { pathToFileURL } from 'node:url';
import approval from '../../data/playtests/d112-pirate-playtest.json' with { type: 'json' };
import expansion from '../../data/progression/t1100-expansion-rewards.json' with { type: 'json' };
import { applyAction, createCatalog, createGame, getPlayerView, starterDeck } from '../../packages/engine/src/index.ts';
import { rankBotActions } from '../../packages/engine/src/bot.ts';
import {PIRATE_CARDS,PIRATE_TOKENS} from '../../packages/engine/src/pirate-cards.ts';
import type { Deck, GameState, PlayerId } from '../../packages/engine/src/types.ts';
import { CardStore } from '../server/card-store.ts';

type TrialRole = 'aggro' | 'control' | 'big';
const roles: Record<TrialRole, string[]> = {
  aggro: ['어그로','범용'],
  control: ['컨트롤','범용'],
  big: ['빅덱','범용'],
};
export function createPirateTrial(role: TrialRole, seed = 112): GameState {
  const { cards } = new CardStore().read(approval.activeCardBaseline + '.json');
  const exclusive=PIRATE_CARDS.map(card=>({...card,collectible:false as const}));
  const catalog=createCatalog([...cards,...exclusive,...PIRATE_TOKENS]);
  const expansionIds = new Set(expansion.map(card => card.id));
  const neutral = cards.filter(card => card.class === 'neutral' && card.collectible !== false && !expansionIds.has(card.id));
  const preferred = neutral.sort((a,b) => role === 'big' ? b.cost-a.cost : a.cost-b.cost);
  const trial = approval.cards.filter(card => roles[role].includes(card.role))
    .flatMap(card => card.rarity === 'legendary' ? [card.id] : [card.id,card.id]);
  const deck: Deck = { heroClass:'pirate', cards:[...trial,...preferred.map(card=>card.id)].slice(0,30) };
  const publicPool = cards.filter(card=>card.collectible!==false&&!expansionIds.has(card.id)).map(card=>card.id);
  return createGame(catalog,[deck,starterDeck(createCatalog(cards.filter(card=>!expansionIds.has(card.id))),'mage')],{
    seed, firstPlayer:0, seats:[
      {exclusiveDeckIds:exclusive.map(card=>card.id),generationPool:publicPool},
      {generationPool:publicPool},
    ],
  });
}

function show(state: GameState, viewer: PlayerId): void {
  const view = getPlayerView(state,viewer);
  console.log(JSON.stringify({
    turn: state.turn, active:state.activePlayer, phase:state.phase,
    players:state.players.map(p=>({health:p.health,armor:p.armor,mana:p.mana,weapon:p.weapon,secretCount:p.secrets.length,board:p.board.map(m=>({id:m.instanceId,name:state.catalog[m.cardId].name,attack:m.attack,health:m.health,attacks:m.attacksRemaining}))})),
    hand:state.players[viewer].hand.map(c=>({id:c.instanceId,name:state.catalog[c.cardId].name,printedCost:state.catalog[c.cardId].cost,discount:c.costDiscount??0})),
    reservations:state.pirateReservations?.map(r=>({card:state.catalog[r.card.cardId].name,turn:r.turn,timing:r.timing})),
    choice:state.pendingChoice?.owner===viewer ? state.pendingChoice.cards.map(c=>({id:c.instanceId,name:state.catalog[c.cardId].name})) : undefined,
    history:state.history.slice(-6), viewer, viewRevision:view.revision,
  },null,2));
}

function botStep(state:GameState): GameState {
  const seat=state.activePlayer;
  for(const action of rankBotActions(getPlayerView(state,seat),state.catalog,seat,1)){
    try{return applyAction(state,seat,action);}catch(error){if(!(error instanceof Error)||error.name!=='RuleError')throw error;}
  }
  return applyAction(state,seat,{type:'endTurn'});
}

async function main() {
  const option = process.argv[2] ?? 'aggro';
  if (!Object.hasOwn(roles,option)) throw new Error('사용법: node apps/cli/pirate-playtest.ts aggro|control|big [--auto]');
  let state = createPirateTrial(option as TrialRole);
  for(const seat of [0,1] as const)state=applyAction(state,seat,{type:'mulligan',replace:[]});
  if(process.argv.includes('--auto')){
    let turn=0;
    for(let n=0;n<160&&state.phase==='playing'&&state.turn<=12;n++){
      if(turn!==state.turn){turn=state.turn;console.log(`턴 ${Math.ceil(turn/2)} / 좌석 ${state.activePlayer}`);}
      const before=state.history.length;
      state=botStep(state);
      for(const line of state.history.slice(before))console.log('  '+line.message);
    }
    show(state,0);
    return;
  }
  const input = createInterface({input:process.stdin,output:process.stdout});
  try{
    console.log('해적 독립 시험전 · 임시 이름/삽화 미적용 · JSON 행동, auto, end, quit');
    while(state.phase==='playing'){
      if(state.activePlayer===1){state=botStep(state);continue;}
      show(state,0);
      const command=await input.question('행동 > ');
      if(command==='quit')break;
      try{
        if(command==='auto')state=botStep(state);
        else state=applyAction(state,0,command==='end'?{type:'endTurn'}:JSON.parse(command));
      }catch(error){console.error(error instanceof Error?error.message:error);}
    }
  }finally{input.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
