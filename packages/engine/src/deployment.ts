import type {Catalog,Deployment,Tribe} from './types.ts';

export function deployedTypes(deployments:readonly Deployment[]|undefined,catalog:Catalog,sourceId:string,filter:{tribe?:Tribe;deceased?:boolean}={}):string[]{
  const ids=new Set<string>();
  for(const entry of deployments??[]){
    if(entry.cardId===sourceId||filter.deceased&&!entry.died)continue;
    const card=catalog[entry.cardId];
    if(card?.kind!=='minion'||card.cost<6||filter.tribe&&card.tribe!==filter.tribe)continue;
    ids.add(card.id);
  }
  return [...ids];
}
