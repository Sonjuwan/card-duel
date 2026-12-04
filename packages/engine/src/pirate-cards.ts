import revised from '../../../data/playtests/t112-pirate-catalog.json' with {type:'json'};
import approval from '../../../data/playtests/d112-pirate-playtest.json' with {type:'json'};
import {pirateTrialId as id} from './pirate-trial.ts';
import type {Card,Effect,Tribe} from './types.ts';

type Definition=Exclude<Card,{kind:'coin'}>;
const noEffect: Effect[] = [{ kind: 'noEffect' }];

function pirateCard(entry: typeof approval.cards[number]): Definition {
  const base = { id: entry.id, name: entry.name, cost: entry.cost, class: 'pirate' as const, rarity: entry.rarity as Definition['rarity'], description: entry.rules };
  switch (entry.kind) {
    case 'minion': {
      const card: Extract<Definition, {kind:'minion'}> = {
        ...base, kind: 'minion', attack: entry.attack!, health: entry.health!, tribe: entry.tribeId as Tribe, battlecry: noEffect,
      };
      if (entry.id === id('armored_boarders') || entry.id === id('advance_boarder')) card.keywords = ['charge'];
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
      if (entry.id === id('deck_cannon')) {
        card.targetRule = 'enemyCharacter';
        card.effects = [{kind:'damage',target:'chosen',amount:5}];
      } else if ([id('grappling_hooks'), id('towing_harpoon')].includes(entry.id)) {
        card.targetRule = 'enemyMinion';
        card.effects = [{kind:'freeze',target:'chosen'}];
      }
      return card;
    }
    case 'weapon':
      return { ...base, kind: 'weapon', attack: entry.attack!, durability: entry.durability!, immuneAgainstMinions: true };
    case 'secret':
      if (entry.id === id('deck_ambush')) return { ...base, kind: 'secret', trigger: 'enemyAttackHero', needsMinionAttacker: true, effects:[{kind:'damage',target:'eventAttacker',amount:6}] };
      if (entry.id === id('hidden_reinforcements')) return { ...base, kind: 'secret', trigger: 'friendlyMinionDied', needsBoardSpace:true, effects:[{kind:'summon',cardId:id('hidden_sailor'),count:1}] };
      return { ...base, kind: 'secret', trigger: 'enemyPlayMinion', effects:[{kind:'modifyLargeHand',mode:'random',discount:3}] };
    default:
      throw new Error(`Unknown trial kind: ${entry.kind}`);
  }
}

export const PIRATE_CARDS=approval.cards.map(pirateCard);
export const PIRATE_BASIC_IDS=PIRATE_CARDS.filter(card=>card.rarity==='basic').map(card=>card.id);
export const PIRATE_TOKENS:Definition[] = approval.tokens.map(token => ({
    id: token.id, name: token.tribeId === 'pirate' ? '선원' : '보급 증원',
    kind: 'minion', class: 'pirate', cost: 0, rarity: 'basic', collectible: false,
    description: '', attack: token.attack, health: token.health, tribe: token.tribeId as Tribe,
  }));

export const T112_PIRATE_CATALOG=revised as Definition[];
