import { createInterface } from 'node:readline/promises';
import { pathToFileURL } from 'node:url';
import approval from '../../data/playtests/d112-pirate-playtest.json' with { type: 'json' };
import expansion from '../../data/progression/t1100-expansion-rewards.json' with { type: 'json' };
import { applyAction, createCatalog, createGame, getPlayerView, starterDeck } from '../../packages/engine/src/index.ts';
import { rankBotActions } from '../../packages/engine/src/bot.ts';
import { pirateTrialId as id } from '../../packages/engine/src/pirate-trial.ts';
import type { Card, Deck, Effect, GameState, HeroPower, PlayerId, Tribe } from '../../packages/engine/src/types.ts';
import { CardStore } from '../server/card-store.ts';

type Definition = Exclude<Card, { kind: 'coin' }>;
type TrialRole = 'aggro' | 'control' | 'big';
const roles: Record<TrialRole, string[]> = {
  aggro: ['어그로','범용'],
  control: ['컨트롤','범용'],
  big: ['빅덱','범용'],
};
const noEffect: Effect[] = [{ kind: 'noEffect' }];

function trialCard(entry: typeof approval.cards[number]): Definition {
  const base = { id: entry.id, name: entry.name, cost: entry.cost, class: 'warrior' as const, rarity: entry.rarity as Definition['rarity'], collectible: false, description: entry.rules };
  switch (entry.kind) {
    case 'minion': {
      const card: Extract<Definition, {kind:'minion'}> = {
        ...base, kind: 'minion', attack: entry.attack!, health: entry.health!, tribe: entry.tribeId as Tribe, battlecry: noEffect,
      };
      if (entry.id === id('armored_boarders') || entry.id === id('advance_boarder')) card.keywords = ['charge'];
      if (entry.id === id('supply_deckhand')) card.battlecry = [{ kind: 'armor', amount: 2 }];
      if (entry.id === id('ironclad_captain')) card.endTurn = [{ kind: 'buff', target: 'otherFriendlyMinions', tribe: 'pirate', attack: 1, health: 0 }];
      if (entry.id === id('hook_sailor')) {
        card.targetRule = 'enemyMinion';
        card.battlecry = [
          { kind: 'damage', target: 'chosen', amount: 2, condition: {kind:'chosenFrozen'} },
          { kind: 'freeze', target: 'chosen' },
        ];
      }
      return card;
    }
    case 'spell': {
      const card: Extract<Definition, {kind:'spell'}> = { ...base, kind: 'spell', effects: noEffect };
      if ([id('deck_cannon'), id('grappling_hooks'), id('towing_harpoon')].includes(entry.id)) card.targetRule = 'enemyMinion';
      if (entry.id !== id('deck_cannon') && card.targetRule) card.effects = [{ kind: 'freeze', target: 'chosen' }];
      if (entry.id === id('deck_cannon')) card.effects = [{kind:'damage',target:'chosen',amount:5}];
      return card;
    }
    case 'weapon':
      return { ...base, kind: 'weapon', attack: entry.attack!, durability: entry.durability!, immuneAgainstMinions: true };
    case 'secret':
      if (entry.id === id('deck_ambush')) return { ...base, kind: 'secret', trigger: 'enemyAttackHero', needsMinionAttacker: true, effects:[{kind:'damage',target:'eventAttacker',amount:6}] };
      if (entry.id === id('hidden_reinforcements')) return { ...base, kind: 'secret', trigger: 'friendlyMinionDied', needsBoardSpace:true, effects:[{kind:'summon',cardId:id('hidden_sailor'),count:1}] };
      return { ...base, kind: 'secret', trigger: 'enemyPlayMinion', effects:[{kind:'modifyLargeHand',mode:'random',discount:2}] };
    default:
      throw new Error(`Unknown trial kind: ${entry.kind}`);
  }
}

export function createPirateTrial(role: TrialRole, seed = 112): GameState {
  const { cards } = new CardStore().read(approval.activeCardBaseline + '.json');
  const exclusive = approval.cards.map(trialCard);
  const tokens: Definition[] = approval.tokens.map(token => ({
    id: token.id, name: token.tribeId === 'pirate' ? '선원' : '보급 증원',
    kind: 'minion', class: 'warrior', cost: 0, rarity: 'basic', collectible: false,
    description: '', attack: token.attack ?? 1, health: token.health ?? 1, tribe: token.tribeId as Tribe,
  }));
  const catalog = createCatalog([...cards, ...exclusive, ...tokens]);
  const expansionIds = new Set(expansion.map(card => card.id));
  const neutral = cards.filter(card => card.class === 'neutral' && card.collectible !== false && !expansionIds.has(card.id));
  const preferred = neutral.sort((a,b) => role === 'big' ? b.cost-a.cost : a.cost-b.cost);
  const trial = approval.cards.filter(card => roles[role].includes(card.role))
    .flatMap(card => card.rarity === 'legendary' ? [card.id] : [card.id,card.id]);
  const deck: Deck = { heroClass:'warrior', cards:[...trial,...preferred.map(card=>card.id)].slice(0,30) };
  const publicPool = cards.filter(card=>card.collectible!==false&&!expansionIds.has(card.id)).map(card=>card.id);
  const power: HeroPower = {
    name: approval.heroPower.name, cost: approval.heroPower.cost,
    description: '무작위 적 하수인 하나에게 피해를 2 줍니다.',
    effects: [{kind:'damage',target:'randomEnemyMinion',amount:approval.heroPower.damage}],
  };
  return createGame(catalog,[deck,starterDeck(createCatalog(cards.filter(card=>!expansionIds.has(card.id))),'mage')],{
    seed, firstPlayer:0, seats:[
      {exclusiveDeckIds:exclusive.map(card=>card.id),power,generationPool:publicPool},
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
