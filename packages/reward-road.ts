import type {AccountProfile, CardUnlock, GrowthView, RewardPath, RewardRoadProgress} from './account-protocol.ts';

export const ORIGINAL_REWARD_PATH = 'original';
export const REWARD_CARD_XP = 100;
export const rewardPathId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(value) && value !== 'constructor';

export function rewardPaths(growth: GrowthView): readonly RewardPath[] {
  return growth.rewardPaths ?? [{
    id: ORIGINAL_REWARD_PATH,
    name: '오리지널 보상의 길',
    cardIds: growth.unlocks.map(card => card.cardId),
    unlocks: growth.unlocks,
    afterCompletion: 'accumulate'
  }];
}

export function rewardMilestones(path:RewardPath): {xp:number;cards:CardUnlock[]}[] {
  const milestones:{xp:number;cards:CardUnlock[]}[]=[];
  for(const card of path.preview?.unlocks??path.unlocks){
    const previous=milestones.at(-1);
    if(previous?.xp===card.xp)previous.cards.push(card);
    else milestones.push({xp:card.xp,cards:[card]});
  }
  return milestones;
}

export function rewardPathXp(path:RewardPath):number {
  return (path.preview?.unlocks??path.unlocks).at(-1)?.xp??0;
}

export function rewardProgressXp(profile:AccountProfile,path:RewardPath):number {
  const saved=profile.rewardRoad?.paths[path.id];
  if(!saved)return path.id===ORIGINAL_REWARD_PATH?profile.xp:0;
  const credit=saved.complete?(profile.rewardRoad?.legacyCompletionXp?.[path.id]??0):0;
  return Math.min(rewardPathXp(path),saved.xp+credit);
}

export function activeRewardPath(profile: AccountProfile, growth: GrowthView) {
  const paths = rewardPaths(growth);
  const path = growth.rewardRoadMode==='sequential'
    ? paths.find(item=>!profile.rewardRoad?.paths[item.id]?.complete)??paths.at(-1)!
    : paths.find(item=>item.id===profile.rewardRoad?.selectedPathId)??paths[0];
  const xp = rewardProgressXp(profile,path);
  return {path, xp};
}

export function syncRewardRoad(profile: AccountProfile, growth: GrowthView): AccountProfile {
  const paths = rewardPaths(growth);
  const owned = new Set([...profile.ownedCards, ...growth.starterIds]);
  const previous = profile.rewardRoad;
  if(growth.rewardRoadMode!=='sequential'){
    const path=paths[0];
    for(const card of path.unlocks)if(card.xp<=profile.xp)owned.add(card.cardId);
    return {...profile,ownedCards:[...owned].sort()};
  }

  const legacyCompletionXp = {...previous?.legacyCompletionXp};
  if(previous?.schema!==2){
    // Preserve a completed legacy path even if the new schedule costs more.
    // Actual lifetime XP is consumed once. This credit can only satisfy the
    // already-owned path's remaining cost and never carries into another path.
    let available = profile.xp;
    for(const path of paths){
      if(path.preview || !path.unlocks.every(card=>owned.has(card.cardId)))break;
      const total=rewardPathXp(path);
      if(available<total)legacyCompletionXp[path.id]=total-available;
      available=Math.max(0,available-total);
    }
  }
  const required = (path:RewardPath) => {
    const total=rewardPathXp(path);
    return total-Math.min(total,legacyCompletionXp[path.id]??0);
  };
  const capacity = paths.reduce((sum,path)=>sum+required(path),0);
  const reservedXp = Math.max(previous?.reservedXp??0,profile.xp-capacity);
  let available = profile.xp-reservedXp;
  let blocked:boolean=false;
  const progress:RewardRoadProgress['paths'] = {};
  for(const path of paths){
    const target=required(path);
    const used:number=blocked?0:Math.min(available,target);
    const xp=blocked?0:used+rewardPathXp(path)-target;
    available-=used;
    for(const card of path.unlocks){
      if(path.preview||blocked||card.xp>xp)break;
      owned.add(card.cardId);
    }
    const complete:boolean=!blocked&&!path.preview&&used===target;
    progress[path.id]={xp:used,complete};
    blocked ||= !complete;
  }
  const active = paths.find(path=>!progress[path.id].complete)??paths.at(-1)!;
  return {...profile,ownedCards:[...owned].sort(),rewardRoad:{
    schema:2,selectedPathId:active.id,paths:progress,reservedXp,legacyCompletionXp,
    ...(previous?.schema===2&&previous.migration?{migration:previous.migration}:{}),
    ...(previous&&previous.schema===undefined?{migration:{
      previousPathId:previous.selectedPathId,previousPaths:previous.paths,lifetimeXp:profile.xp,
    }}:{}),
  }};
}
