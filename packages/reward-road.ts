import type {AccountProfile, CardUnlock, GrowthView, RewardPath, RewardRoadProgress} from './account-protocol.ts';

export const ORIGINAL_REWARD_PATH = 'original';
export const REWARD_CARD_XP = 100; // Historical flat pricing.
export const REWARD_XP_BY_RARITY = {basic:0,common:100,rare:200,epic:400,legendary:800} as const;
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

export function playerRewardPaths(growth:GrowthView):readonly RewardPath[]{
  const paths=rewardPaths(growth);
  return growth.expansionsDeveloperOnly?paths.slice(0,1):paths;
}

export function rewardMilestones(path:RewardPath): {xp:number;cost:number;cards:CardUnlock[]}[] {
  const milestones:{xp:number;cost:number;cards:CardUnlock[]}[]=[];
  for(const card of path.preview?.unlocks??path.unlocks){
    const previous=milestones.at(-1);
    if(previous?.xp===card.xp)previous.cards.push(card);
    else milestones.push({xp:card.xp,cost:card.xp-(previous?.xp??0),cards:[card]});
  }
  return milestones;
}

export function rewardPathXp(path:RewardPath):number {
  return (path.preview?.unlocks??path.unlocks).at(-1)?.xp??0;
}

export function rewardProgressXp(profile:AccountProfile,path:RewardPath):number {
  const saved=profile.rewardRoad?.paths[path.id];
  if(!saved)return path.id===ORIGINAL_REWARD_PATH?profile.xp:0;
  if(profile.rewardRoad?.schema===3)return Math.min(rewardPathXp(path),profile.rewardRoad.displayXp?.[path.id]??0);
  const credit=saved.complete?(profile.rewardRoad?.legacyCompletionXp?.[path.id]??0):0;
  return Math.min(rewardPathXp(path),saved.xp+credit);
}

export function activeRewardPath(profile: AccountProfile, growth: GrowthView) {
  const paths = playerRewardPaths(growth);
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


  // Flat-price previews could reserve overflow before their cards became available.
  const resumeFlatOverflow = previous?.schema===2&&Object.values(previous.paths).some(path=>!path.complete);
  const reservedBefore = resumeFlatOverflow?0:previous?.reservedXp??0;
  // Historic spend is deducted once. Prepaid cards only waive their own cost.
  const prepaid = previous?.schema===3 ? previous.prepaid! : migrateFlatPricing(profile,paths,owned);
  let available = profile.xp-reservedBefore-Object.values(prepaid).reduce((sum, entry)=>sum+entry.spentXp,0);
  const progress:RewardRoadProgress['paths'] = {};
  const displayXp:NonNullable<RewardRoadProgress['displayXp']> = {};
  let blocked = false;
  for(const path of paths){
    if(growth.expansionsDeveloperOnly&&path.id!==ORIGINAL_REWARD_PATH){
      // Freeze previously earned progress. Excess lifetime XP remains available
      // when this road is released, without being counted as a new reward now.
      progress[path.id]=previous?.paths[path.id]??{xp:0,complete:false};
      displayXp[path.id]=previous?.displayXp?.[path.id]??(progress[path.id].complete?rewardPathXp(path):0);
      continue;
    }
    const credit = prepaid[path.id];
    const held = new Set(credit?.cardIds);
    const before = available;
    let displayed = 0;
    let reachedEnd:boolean = !blocked;
    if(!blocked){
      for(const step of rewardMilestones(path)){
        const cost = step.cost;
        const waived = waivedXp(step.cards,held,cost);
        const payable = cost-waived;
        if(available<payable){
          displayed+=waived+available;
          available=0;
          reachedEnd=false;
          break;
        }
        available-=payable;
        displayed=step.xp;
        if(!path.preview)for(const card of step.cards)owned.add(card.cardId);
      }
    }
    // Older independent routes may already be complete ahead of the active route.
    const complete:boolean = !path.preview&&(reachedEnd||path.unlocks.every(card=>held.has(card.cardId)));
    if(complete)displayed=rewardPathXp(path);
    progress[path.id]={xp:(credit?.spentXp??0)+before-available,complete};
    displayXp[path.id]=displayed;
    blocked ||= !complete;
  }
  const accessible=playerRewardPaths(growth);
  const active = accessible.find(path=>!progress[path.id].complete)??accessible.at(-1)!;
  const reservedXp = reservedBefore+(accessible.length===paths.length?available:0);
  const migration = previous?.migration??(previous&&previous.schema===undefined?{
    previousPathId:previous.selectedPathId,previousPaths:previous.paths,lifetimeXp:profile.xp,
  }:undefined);
  return {...profile,ownedCards:[...owned].sort(),rewardRoad:{
    schema:3,selectedPathId:active.id,paths:progress,reservedXp,prepaid,displayXp,
    ...(migration?{migration}:{}),
  }};
}

function waivedXp(cards:readonly CardUnlock[],held:ReadonlySet<string>,cost:number):number{
  return cards.reduce((sum,card)=>sum+(held.has(card.cardId)?card.costXp??cost/cards.length:0),0);
}

function migrateFlatPricing(profile:AccountProfile,paths:readonly RewardPath[],owned:Set<string>){
  const previous=profile.rewardRoad;
  let available=profile.xp-(previous?.reservedXp??0);
  const prepaid:NonNullable<RewardRoadProgress['prepaid']>={};
  for(const path of paths){
    if(path.preview)continue;
    const saved=previous?.paths[path.id];
    const complete=saved?.complete||path.unlocks.every(card=>owned.has(card.cardId));
    if(saved?.complete)for(const card of path.unlocks)owned.add(card.cardId);
    const cardIds=path.unlocks.filter(card=>owned.has(card.cardId)).map(card=>card.cardId);
    if(!cardIds.length)continue;
    const flatCredit=previous?.legacyCompletionXp?.[path.id]??0;
    const budget=Math.min(available,previous?.schema===2?(saved?.xp??0):available);
    let flatThreshold=0;
    let spentXp=0;
    for(const step of rewardMilestones(path)){
      flatThreshold+=step.cards.length*REWARD_CARD_XP;
      const charged=Math.max(0,flatThreshold-flatCredit);
      if(charged>budget||!step.cards.every(card=>owned.has(card.cardId)))break;
      spentXp=charged;
    }
    if(complete)spentXp=Math.min(budget,Math.max(0,path.unlocks.length*REWARD_CARD_XP-flatCredit));
    prepaid[path.id]={spentXp,cardIds};
    available-=spentXp;
  }
  return prepaid;
}

/** Additional XP required for this milestone on the current route. */
export function rewardXpRemaining(profile:AccountProfile,path:RewardPath,target:number):number{
  const xp=rewardProgressXp(profile,path);
  const held=new Set(profile.rewardRoad?.prepaid?.[path.id]?.cardIds);
  let remaining=Math.max(0,target-xp);
  let previous=0;
  for(const step of rewardMilestones(path)){
    if(step.xp>target)break;
    // Credit at the next milestone is already included in display XP.
    if(previous>xp || previous===xp&&profile.rewardRoad?.selectedPathId!==path.id)remaining-=waivedXp(step.cards,held,step.cost);
    previous=step.xp;
  }
  return Math.max(0,remaining);
}
