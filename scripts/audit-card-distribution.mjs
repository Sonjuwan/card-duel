import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export const rarityOrder=['basic','common','rare','epic','legendary'];

export function auditCardDistribution(catalog,cardIds){
  const pool=[...new Set(cardIds)].map(id=>{
    const card=catalog.get(id);
    if(!card||card.kind==='coin'||card.collectible===false)throw Error(`Invalid collectible card ${id}`);
    return card;
  });
  const countsCost1To9=Array.from({length:9},(_,i)=>rarityOrder.map(rarity=>
    pool.filter(card=>card.cost===i+1&&card.rarity===rarity).length));
  const denominator=countsCost1To9.flat().reduce((sum,n)=>sum+n,0);
  const increases=[];
  for(const [cost,row] of countsCost1To9.entries()){
    for(const [tier,count] of row.entries()){
      if(tier>0&&row[tier-1]<count)increases.push({axis:'rarity',cost:cost+1,rarity:rarityOrder[tier],before:row[tier-1],after:count});
      if(cost>0&&countsCost1To9[cost-1][tier]<count)increases.push({axis:'cost',cost:cost+1,rarity:rarityOrder[tier],before:countsCost1To9[cost-1][tier],after:count});
    }
  }
  return {
    cards:pool.length,countsCost1To9,denominator,increases,
    costZero:pool.filter(card=>card.cost===0).length,
    cost10Plus:pool.filter(card=>card.cost>=10).length,
  };
}

export function compareCardDistribution(reference,pool){
  const {denominator}=pool;
  return reference.countsCost1To9.map((row,i)=>row.map((count,j)=>{
    const expected=reference.denominator?count*denominator/reference.denominator:0;
    return Number((pool.countsCost1To9[i][j]-expected).toFixed(3));
  }));
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const read=path=>JSON.parse(readFileSync(path,'utf8'));
  const catalog=new Map(read(process.argv[2]??'data/cards/v0.41.0.json').map(card=>[card.id,card]));
  const base=auditCardDistribution(catalog,read('data/designs/dec10-base/roster.json').cardIds);
  const expansion=auditCardDistribution(catalog,read(process.argv[3]??'data/progression/t1100-expansion-rewards.json').map(card=>card.id));
  console.log(JSON.stringify({rarityOrder,base,expansion,expansionDeltaFromBaseRatio:compareCardDistribution(base,expansion)},null,2));
}
