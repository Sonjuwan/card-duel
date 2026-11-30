import {HERO_CLASSES} from './engine/src/index.ts';
import type {Card, HeroClass, Rarity} from './engine/src/index.ts';
import type {CardUnlock, RewardPath, RewardPreviewCard} from './account-protocol.ts';
import {ORIGINAL_REWARD_PATH, REWARD_XP_BY_RARITY, rewardPathId} from './reward-road.ts';
import configuredPaths from '../data/progression/reward-paths.json' with {type:'json'};
import expansionPreview from '../data/progression/t1100-expansion-rewards.json' with {type:'json'};

export const FIRST_EXPANSION_LABEL='제1확장팩 · 강철과 잿더미';

const rarities = ['common','rare','epic','legendary'] as const;
type DeckCard = Exclude<Card,{kind:'coin'}>;
type CardClass = HeroClass | 'neutral';
type RewardCard = Pick<DeckCard,'id'|'class'|'rarity'>;
export interface RewardPathDefinition {
  id: string;
  name: string;
  cardIds?: readonly string[];
  previewCards?: readonly RewardPreviewCard[];
  order: Partial<Record<Rarity,Partial<Record<CardClass,readonly string[]>>>>;
  neutralLegendaryGroups?: readonly (readonly string[])[];
}

const original = configuredPaths[0] as RewardPathDefinition;
export const DEFAULT_REWARD_PATHS: readonly RewardPathDefinition[] = [
  {...original,neutralLegendaryGroups:[
    ['leeroy_jenkins','old_murk_eye','bloodmage_thalnos','tinkmaster_overspark','harrison_jones','cairne_bloodhoof','baron_geddon','ysera','nozdormu'],
    ['nat_pagle','captain_greenskin','elite_tauren_chieftain','sylvanas_windrunner','the_black_knight','hogger','ragnaros','alexstrasza','onyxia'],
    ['millhouse_manastorm','king_mukla','lorewalker_cho','illidan_stormrage','gelbin_mekkatorque','the_beast','gruul','malygos','deathwing'],
  ]},
  {id:'expansion-1',name:FIRST_EXPANSION_LABEL,previewCards:expansionPreview as RewardPreviewCard[],order:{},neutralLegendaryGroups:[
    ['exp1_c_0093','exp1_c_0101','exp1_c_0444','exp1_c_0484','exp1_c_0492','exp1_c_0500'],
    ['exp1_c_0109','exp1_c_0125','exp1_c_0452','exp1_c_0460','exp1_c_0468','exp1_c_0508'],
    ['exp1_c_0117','exp1_c_0133','exp1_c_0476','exp1_c_0516','exp1_c_0524'],
  ]},
];

const expansionIds=new Set(DEFAULT_REWARD_PATHS.slice(1).flatMap(path=>path.cardIds??path.previewCards?.map(card=>card.id)??[]));

export function isExpansionCardId(id:string):boolean{
  return expansionIds.has(id);
}

export function assertPlayerDeck(cards:readonly string[]):void{
  if(cards.some(isExpansionCardId))throw Error('확장팩 카드는 현재 개발자 모드에서만 사용할 수 있습니다.');
}

function orderCardGroups(cards: RewardCard[], path:RewardPathDefinition) {
  const byId = new Map(cards.map(card=>[card.id,card]));
  const groups: RewardCard[][] = [];
  const powerOrder: RewardCard[] = [];
  for (const rarity of rarities) {
    const queues = [...HERO_CLASSES,'neutral' as const].map(hero=>{
      const ids = path.order[rarity]?.[hero] ?? [];
      const seen = new Set<string>();
      const predefined: RewardCard[] = [];
      for (const id of ids) {
        if (seen.has(id)) throw Error(`Duplicate reward card: ${id}`);
        seen.add(id);
        const card = byId.get(id);
        if (!card) continue;
        if (card.rarity !== rarity || card.class !== hero) throw Error(`Reward card in wrong queue: ${id}`);
        predefined.push(card);
      }
      const unlisted = cards.filter(card=>card.rarity===rarity && card.class===hero && !seen.has(card.id));
      return [...predefined,...unlisted.sort((a,b)=>a.id.localeCompare(b.id))];
    });
    const neutral = queues.pop()!;
    const rounds = Math.max(1,...queues.map(queue=>queue.length));
    for (let round=0;round<rounds;round++) {
      const batch = queues.flatMap(queue=>queue[round]?[queue[round]]:[]);
      const from = Math.floor(round*neutral.length/rounds);
      const to = Math.floor((round+1)*neutral.length/rounds);
      powerOrder.push(...batch,...neutral.slice(from,to));
      if(rarity==='legendary'){
        if(batch.length)groups.push(batch);
      }else{
        groups.push(...[...batch,...neutral.slice(from,to)].map(card=>[card]));
      }
    }
    if(rarity==='legendary'){
      const assigned = new Set<string>();
      for(const ids of path.neutralLegendaryGroups??[]){
        const batch:RewardCard[] = [];
        for(const id of ids){
          const card=byId.get(id);
          if(!card)continue; // Older developer catalogs can lack a configured card.
          if(card.rarity!=='legendary'||card.class!=='neutral'||assigned.has(id))throw Error(`Invalid legendary group card: ${id}`);
          batch.push(card);
          assigned.add(id);
        }
        if(batch.length)groups.push(batch);
      }
      const remaining=neutral.filter(card=>!assigned.has(card.id));
      if(remaining.length)groups.push(remaining);
    }
  }
  return {groups,powerOrder};
}

export function buildRewardPaths(
  cards: DeckCard[],
  starter: ReadonlySet<string>,
  overrides: Readonly<Record<string,number>>,
  definitions: readonly RewardPathDefinition[]
): RewardPath[] {
  const [original,...expansions] = definitions;
  if (original?.id !== ORIGINAL_REWARD_PATH || original.cardIds || original.previewCards) throw Error('Original reward path must be registered first');
  const usedSets = new Set<string>();
  const assigned = new Set<string>();
  const catalog = new Map(cards.map(card=>[card.id,card]));
  for (const path of definitions) {
    if (!rewardPathId(path.id) || usedSets.has(path.id) || !path.name.trim()) throw Error(`Invalid reward path: ${path.id}`);
    usedSets.add(path.id);
  }
  for (const path of expansions) {
    const ids = path.previewCards?.map(card=>card.id) ?? path.cardIds;
    if (!ids?.length || path.previewCards && path.cardIds) throw Error(`Missing or ambiguous cards for reward path: ${path.id}`);
    for (const id of ids) {
      if (assigned.has(id) || starter.has(id) || (!path.previewCards && !catalog.has(id))) throw Error(`Invalid or duplicate reward set card: ${id}`);
      assigned.add(id);
    }
  }
  return definitions.map(path=>{
    const members = path.previewCards ?? (path.cardIds ? path.cardIds.map(id=>catalog.get(id)!) : cards.filter(card=>!assigned.has(card.id)&&!starter.has(card.id)));
    const loaded = members.reduce((sum,card)=>sum+Number(catalog.has(card.id)),0);
    for(const card of path.previewCards??[]){
      const actual=catalog.get(card.id);
      if(actual&&(actual.class!==card.class||actual.rarity!==card.rarity))throw Error(`Reward card does not match the design: ${card.id}`);
    }
    const {groups,powerOrder} = orderCardGroups([...members],path);
    const powers = new Map(powerOrder.map((card,index)=>[card.id,Math.max(2,overrides[card.id]??2+Math.floor(index*24/powerOrder.length))]));
    // Preserve all existing reward indices and costs. New Pirate rewards follow
    // the established road until the campaign's separate allocation is applied.
    const pirates=members.filter(card=>card.class==='pirate').sort((a,b)=>rarities.indexOf(a.rarity as typeof rarities[number])-rarities.indexOf(b.rarity as typeof rarities[number]));
    for(const card of pirates){
      groups.push([card]);
      powers.set(card.id,overrides[card.id]??25);
    }
    let xp = 0;
    const unlocks:CardUnlock[] = groups.flatMap(group=>{
      xp += group.reduce((cost,card)=>cost+REWARD_XP_BY_RARITY[card.rarity],0);
      return group.map(card=>({cardId:card.id,power:powers.get(card.id)!,xp,costXp:REWARD_XP_BY_RARITY[card.rarity]}));
    });
    const pending=!!path.previewCards&&loaded!==members.length;
    return {id:path.id,name:path.name,cardIds:members.map(card=>card.id).sort(),unlocks:pending?[]:unlocks,afterCompletion:'accumulate',
      ...(pending?{preview:{cards:[...path.previewCards!],unlocks}}:{})};
  });
}
