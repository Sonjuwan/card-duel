import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

/** Do not silently overwrite a trained AI champion or change balance while
 * making UI/PWA-only release candidates. Deliberate card/AI releases must
 * update the reviewed baseline in a separate, explicitly approved change. */
export function verifyPlayableData(baseline,read){
  if(baseline.schemaVersion!==1||!baseline.files||typeof baseline.files!=='object')throw Error('Invalid playable data baseline');
  const paths=Object.keys(baseline.files).sort();
  if(!/^v\d+\.\d+\.\d+\.json$/.test(baseline.activeCardFile))throw Error('Invalid active card revision');
  const activePath='data/cards/'+baseline.activeCardFile;
  const piratePath='data/playtests/t112-pirate-catalog.json';
  const revised=['v0.34.0.json','v0.35.0.json','v0.37.0.json'].includes(baseline.activeCardFile);
  const regional=baseline.activeCardFile==='v0.37.0.json';
  if(regional&&['v0.38.0','v0.39.0','v0.40.0','v0.41.0','v0.42.0','v0.43.0','v0.44.0'].some(version=>!paths.includes(`data/cards/${version}.json`)))throw Error('Approved regional catalog is missing');
  const expectedCount=activePath==='data/cards/v0.23.0.json'?5:regional?14:revised?7:6;
  if(revised&&!paths.includes(piratePath))throw Error('Approved pirate catalog is missing');
  if(paths.length!==expectedCount||!paths.includes(activePath)||!paths.includes('data/cards/active.json')||!paths.includes('data/cards/v0.23.0.json')||!paths.includes('data/progression/online.json')||paths.filter(x=>x.startsWith('data/ai-release/')).length!==2)throw Error('Unexpected guarded playable data files');
  const bytes={};
  for(const path of paths){
    if(path!==piratePath&&!/^data\/(?:cards\/(?:active|v\d+\.\d+\.\d+)\.json|progression\/online\.json|ai-release\/[a-f0-9]{64}\/champion\.json)$/.test(path))throw Error('Unsafe playable data path: '+path);
    const content=read(path);const actual=createHash('sha256').update(content).digest('hex');
    if(actual!==baseline.files[path])throw Error('Playable game data drift (approval required): '+path);
    bytes[path]=content;
  }
  const active=JSON.parse(bytes['data/cards/active.json']);
  if(active?.file!==baseline.activeCardFile)throw Error('Active card revision changed');
  const cards=JSON.parse(bytes['data/cards/'+baseline.activeCardFile]);
  if(!Array.isArray(cards)||cards.length!==baseline.expectedActiveCards)throw Error('Card catalog contents changed');
  if(revised){
    const pirate=JSON.parse(bytes[piratePath]).filter(card=>card.collectible!==false);
    const source=[...cards,...pirate];
    const classes=['warrior','shaman','pirate','paladin','hunter','druid','warlock','mage','priest'];
    // Expansion rewards are enumerated outside the protected base roster.
    const expansion=new Set(JSON.parse(read('data/progression/t1100-expansion-rewards.json')).map(card=>card.id));
    for(const hero of classes){
      const roster=source.filter(card=>card.class===hero&&card.collectible!==false&&!expansion.has(card.id));
      if(roster.length!==25||new Set(roster.map(card=>card.id)).size!==25)throw Error('Invalid base class roster: '+hero);
    }
    const expected={basic:10,common:6,rare:5,epic:3,legendary:1};
    for(const [rarity,count] of Object.entries(expected))if(pirate.filter(card=>card.rarity===rarity).length!==count)throw Error('Invalid pirate rarity: '+rarity);
  }
  for(const path of paths.filter(x=>x.startsWith('data/ai-release/'))){
    const champion=JSON.parse(bytes[path]);
    if(champion?.catalogHash!==path.split('/')[2]||champion.schema!==1||!champion.weights||!Object.values(champion.weights).every(Number.isFinite))throw Error('Invalid AI champion '+path);
  }
  return{cards:cards.length,aiChampions:2,guardedFiles:paths.length};
}
function main(){
  const baseline=JSON.parse(readFileSync(resolve('data/integrity/playable-baseline.json'),'utf8'));
  const result=verifyPlayableData(baseline,path=>readFileSync(resolve(path)));
  console.log(`Approved playable data intact: ${result.cards} catalog entries, ${result.aiChampions} AI champions, ${result.guardedFiles} checksums`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){try{main();}catch(error){console.error(error instanceof Error?error.message:String(error));process.exitCode=1;}}
