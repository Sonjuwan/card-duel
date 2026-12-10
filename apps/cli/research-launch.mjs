import {spawnSync} from 'node:child_process';
import {existsSync,readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const [command='status',session='wayrune-research-session',...options]=process.argv.slice(2);
const marker=join(resolve('research-install'),'active-research.json');
const approved=['start','stop','status','recover','select'];
if(!approved.includes(command))throw Error('Unknown research command.');
const fallback=fileURLToPath(new URL('research-session.ts',import.meta.url));
const entry=existsSync(marker)?JSON.parse(readFileSync(marker,'utf8')).entry:fallback;
const result=spawnSync(process.execPath,[entry,command,resolve(session),...options],{stdio:'inherit'});
if(result.error)throw result.error;
process.exitCode=result.status??1;
