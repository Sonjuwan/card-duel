import {readFileSync} from 'node:fs';
import {regionalDeck,regionalRarities} from '../packages/campaign/regional-adventure.ts';
import type {RegionalEncounter,RegionalRarity} from '../packages/campaign/regional-adventure.ts';
import {createCatalog} from '../packages/engine/src/index.ts';
import type {Card,Catalog} from '../packages/engine/src/index.ts';

type Region = {
  id:string;
  slots:Record<RegionalRarity,(string|{id:string})[]>;
};

function verifyRegionalCollection(regions:Region[],encounters:RegionalEncounter[],catalog:Catalog,legacy:boolean){
  const expected=[7,6,5,4];
  const issues:string[]=[];
  const regionIds=new Set<string>();
  const slots=new Map<string,{regionId:string;rarity:RegionalRarity}>();
  if(regions.length!==9)issues.push(`Expected 9 regions, got ${regions.length}`);
  for(const region of regions){
    if(regionIds.has(region.id))issues.push(`Duplicate region: ${region.id}`);
    regionIds.add(region.id);
    const total=regionalRarities.reduce((sum,rarity)=>sum+(region.slots[rarity]?.length??0),0);
    if(legacy&&total!==15)issues.push(`${region.id}: expected 15 active slots, got ${total}`);
    for(const [index,rarity] of regionalRarities.entries()){
      const entries=region.slots[rarity]??[];
      if(!legacy&&entries.length!==expected[index])issues.push(`${region.id}/${rarity}: expected ${expected[index]} slots, got ${entries.length}`);
      for(const entry of entries){
        const id=typeof entry==='string'?entry:entry.id;
        if(slots.has(id))issues.push(`Duplicate collection slot: ${id}`);
        slots.set(id,{regionId:region.id,rarity});
        const card=catalog[id];
        if(!card)issues.push(`Missing catalog definition: ${id}`);
        else if(card.kind==='coin'||card.class!=='neutral'||card.collectible===false||card.rarity!==rarity)
          issues.push(`Catalog card is incompatible with ${rarity} collection slot: ${id}`);
      }
    }
  }

  const encounterIds=new Set<string>();
  const rewardIds=new Set<string>();
  for(const encounter of encounters){
    const {id,rewardCardId,featuredCardId,regionId,rarity}=encounter;
    if(encounterIds.has(id))issues.push(`Duplicate encounter ID: ${id}`);
    encounterIds.add(id);
    if(rewardIds.has(rewardCardId))issues.push(`Duplicate encounter reward: ${rewardCardId}`);
    rewardIds.add(rewardCardId);
    const slot=slots.get(rewardCardId);
    if(!slot||slot.regionId!==regionId||slot.rarity!==rarity)
      issues.push(`Encounter does not match the collection slot: ${id} (${rewardCardId})`);
    if(featuredCardId!==rewardCardId)issues.push(`Featured card differs from reward: ${id}`);
    try{
      regionalDeck(encounter,catalog);
    }catch(error){
      issues.push(`Invalid encounter deck: ${id} (${error instanceof Error?error.message:String(error)})`);
    }
  }
  for(const id of slots.keys()){
    if(!rewardIds.has(id))issues.push(`Missing encounter reward: ${id}`);
  }
  return {regionCount:regionIds.size,slotCount:slots.size,encounterCount:encounterIds.size,issues};
}

const [regionsPath,encountersPath,catalogPath,...options]=process.argv.slice(2);
if(!regionsPath||!encountersPath||!catalogPath||options.some(option=>option!=='--legacy')){
  console.error('Usage: node scripts/verify-regional-collection.ts <regions.json> <encounters.json> <catalog.json> [--legacy]');
  process.exitCode=2;
}else{
  const regionsFile=JSON.parse(readFileSync(regionsPath,'utf8')) as Region[]|{regions:Region[]};
  const regions=Array.isArray(regionsFile)?regionsFile:regionsFile.regions;
  const {encounters}=JSON.parse(readFileSync(encountersPath,'utf8')) as {encounters:RegionalEncounter[]};
  const catalog=createCatalog(JSON.parse(readFileSync(catalogPath,'utf8')) as Card[]);
  const report=verifyRegionalCollection(regions,encounters,catalog,options.includes('--legacy'));
  console.log(JSON.stringify(report,null,2));
  if(report.issues.length)process.exitCode=1;
}
