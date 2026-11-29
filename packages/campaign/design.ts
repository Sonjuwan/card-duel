import design from '../../data/designs/dawn-crossroads/01-campaign.json' with {type:'json'};

export const dawnCrossroads=design;
export const dawnStages=design.stages;
export const dawnRewardIds=design.stages.flatMap(stage=>stage.rewards.map(reward=>reward.id));

const honors=['견습 모험가','정식 모험가','숙련 모험가','정예 모험가','개척자'];
export const dawnRankLevels=design.rank_levels.map(level=>({...level,name:`${honors[Math.floor(level.index/5)]} ${5-level.index%5}`}));
export const dawnFinalTitle='여명의 개척자';
export function dawnRank(points:number){
  let floor=0;
  for(const level of dawnRankLevels){
    const next=floor+level.points_required;
    if(points<next)return {...level,points:points-floor,complete:false as const};
    floor=next;
  }
  const last=dawnRankLevels.at(-1)!;
  return {...last,points:last.points_required,complete:true as const,title:dawnFinalTitle};
}
