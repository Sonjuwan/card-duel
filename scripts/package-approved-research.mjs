import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,readdirSync,writeFileSync,copyFileSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {readPool} from '../apps/cli/research-pool.ts';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const [destination]=process.argv.slice(2);
if(!destination)throw Error('Supply a fresh bundle directory.');
const root=resolve(destination);
mkdirSync(root,{recursive:false});
const program=JSON.parse(readFileSync('research-program.json','utf8'));
const names=[
  'START-APPROVED-RESEARCH.cmd','RESEARCH-UPDATE.cmd','check-node.cmd','RESEARCH-README.txt','research-program.json',
  ...['research-pool.ts','four-policy-pilot.ts','research-match.ts','research-session.ts','research-files.mjs','research-launch.mjs','research-update.mjs','research-autonomous.ts','research-evidence.ts','research-planner.ts','research-ui.mjs','research-ui.html','research-ui-browser.js','research-online.mjs','research-zip.mjs','research-budget.mjs','research-decks.ts','research-bootstrap.mjs','research-github.mjs','research-tuning.ts','research-card-sync.ts']
    .map(file=>'apps/cli/'+file),
  ...readdirSync('packages/engine/src').filter(file=>file.endsWith('.ts')).map(file=>'packages/engine/src/'+file),
  ...['cards/v0.35.0.json','cards/v0.36.0.json','cards/v0.38.0.json','cards/v0.39.0.json','cards/v0.40.0.json','designs/dec10-base/roster.json','designs/dec10-base/roster-v0.38.0.json','designs/dec10-base/roster-v0.39.0.json','designs/dec10-base/roster-v0.40.0.json','designs/dec10-base/d413-encounters.json','designs/dec10-base/regional-encounters.json',
    'designs/dec10-base/research-inventory.json','playtests/t112-pirate-catalog.json','playtests/d112-pirate-playtest.json']
    .map(file=>'data/'+file),
].sort();
for(const name of names){
  mkdirSync(dirname(join(root,name)),{recursive:true});
  copyFileSync(name,join(root,name));
}
writeFileSync(join(root,'package.json'),JSON.stringify({name:'wayrune-approved-research',type:'module',private:true,engines:{node:'>=24 <25'}},null,2)+'\n',{flag:'wx'});
const files=Object.fromEntries([...names,'package.json'].sort().map(name=>[name,digest(readFileSync(join(root,name)))]));
const {info}=readPool();
const manifestSha = digest(readFileSync('apps/cli/research-autonomous.ts'));
const manifest={approvedPool:true,...program,catalogHash:info.catalogHash,rulesHash:info.rulesHash,rosterHash:info.rosterHash,
  policyHash:info.policyHash,activeCards:info.activeCards,autonomousSha256:manifestSha,files};
const data=JSON.stringify(manifest,null,2)+'\n';
writeFileSync(join(root,'research-release.json'),data,{flag:'wx'});
console.log(digest(data));
