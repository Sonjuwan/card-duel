import {createHash,randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {safeResearchPath} from './research-zip.mjs';
import {replaceResearchFile} from './research-files.mjs';
import {closeSync,copyFileSync,existsSync,lstatSync,mkdirSync,openSync,readFileSync,realpathSync,renameSync,rmSync,unlinkSync,writeFileSync} from 'node:fs';
import {dirname,join,relative,resolve,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const hex=/^[a-f0-9]{64}$/;
const version=/^\d+\.\d+\.\d+$/;
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const legacyEntry='apps/cli/ai-training-supervisor.ts';
const approvedEntry='apps/cli/research-session.ts';
function under(root,path){
  const r=relative(root,path);
  return !!r&&!r.startsWith('..')&&!r.includes(':'+sep);
}

/** Local prototype format. The expected manifest digest must be obtained
 * separately from the package being inspected. */
export function inspectResearchBundle(bundle,expected){
  if(!hex.test(expected))throw Error('Supply the independently verified manifest SHA-256.');
  const root=realpathSync(bundle),raw=readFileSync(join(root,'research-release.json'));
  if(digest(raw)!==expected)throw Error('Research manifest digest mismatch.');
  const manifest=JSON.parse(raw);
  const entry=manifest.approvedPool?approvedEntry:legacyEntry;
  if(!version.test(manifest.version)||!manifest.changes?.length||!manifest.changes.every(note=>typeof note==='string'&&note.trim())||
    !hex.test(manifest.catalogHash)||!hex.test(manifest.rulesHash)||!manifest.files?.[entry]||!manifest.files?.['package.json'])
    throw Error('Invalid research manifest.');
  const names=new Set();
  for(const [path,checksum] of Object.entries(manifest.files)){
    if(!safeResearchPath(path)||names.has(path.toLowerCase())||!hex.test(checksum)||
      /^(?:data\/(?:ai|ai-release)(?:\/|$)|ai-training-session(?:\/|$))/i.test(path))
      throw Error('Invalid research package path.');
    names.add(path.toLowerCase());
    const file=join(root,path);
    if(!lstatSync(file).isFile()||!under(root,realpathSync(file))||digest(readFileSync(file))!==checksum)
      throw Error('Research file digest mismatch: '+path);
  }
  const program=JSON.parse(readFileSync(join(root,manifest.approvedPool?'research-program.json':'package.json')));
  if(program.version!==manifest.version)throw Error('Program version differs from the manifest.');
  return {root,manifest,entry};
}

function withIdleSession(session,action){
  mkdirSync(session,{recursive:true});
  const legacy=join(session,'supervisor.lock'),lock=join(session,'research.lock');
  if(existsSync(legacy))throw Error('Request a saved stop and wait for the supervisor to exit.');
  let lease;
  try{lease=openSync(lock,'wx');}
  catch(error){if(error.code==='EEXIST')throw Error('Request a saved stop and wait for the supervisor to exit.');throw error;}
  try{
    writeFileSync(lease,String(process.pid),{flush:true});
    if(existsSync(legacy))throw Error('Request a saved stop and wait for the supervisor to exit.');
    return action();
  }finally{closeSync(lease);unlinkSync(lock);}
}

export function applyResearchBundle(options){
  const verified=inspectResearchBundle(options.bundle,options.expected);
  return withIdleSession(options.session,()=>activateResearchBundle(options,verified));
}

function activateResearchBundle({expected,install,session,probe},{root,manifest,entry}){
  const saved=join(session,'session.json');
  if(existsSync(saved)){
    const previous=JSON.parse(readFileSync(saved));
    if(previous.catalogHash!==manifest.catalogHash||previous.rulesHash&&previous.rulesHash!==manifest.rulesHash)
      throw Error('Use a separate session for this catalog or rule version.');
  }
  mkdirSync(install,{recursive:true});
  const marker=join(install,'active-research.json');
  const previous=existsSync(marker)?JSON.parse(readFileSync(marker)):undefined;
  if(existsSync(saved)&&!JSON.parse(readFileSync(saved)).rulesHash&&previous?.rulesHash!==manifest.rulesHash)
    throw Error('Verify the legacy session rules before adopting it, or use a separate session.');
  const stage=join(install,'.candidate-'+randomUUID()),destination=join(install,manifest.version+'-'+expected.slice(0,12));
  const next=join(install,'.active-'+randomUUID()+'.json');
  const alreadyInstalled=existsSync(destination);
  let installed=false,activated=false;
  try{
    if(!alreadyInstalled){
      mkdirSync(stage,{recursive:false});
      for(const path of Object.keys(manifest.files)){
      mkdirSync(dirname(join(stage,path)),{recursive:true});
      copyFileSync(join(root,path),join(stage,path));
    }
    copyFileSync(join(root,'research-release.json'),join(stage,'research-release.json'));
    inspectResearchBundle(stage,expected);
    } else inspectResearchBundle(destination,expected);
    probe(join(alreadyInstalled?destination:stage,entry),session);
    if(existsSync(join(session,'supervisor.lock')))throw Error('Research restarted during the update.');
    if(!alreadyInstalled){renameSync(stage,destination);installed=true;}
    writeFileSync(next,JSON.stringify({version:manifest.version,entry:join(destination,entry),catalogHash:manifest.catalogHash,rulesHash:manifest.rulesHash,manifestSha256:expected,previous},null,2)+'\n',{flag:'wx',flush:true});
    replaceResearchFile(next,marker);activated=true;
  }finally{
    if(installed&&!activated)rmSync(destination,{recursive:true,force:true});
    rmSync(stage,{recursive:true,force:true});
    rmSync(next,{force:true});
  }
}

export function rollbackResearch(installRoot,sessionRoot){
  return withIdleSession(sessionRoot,()=>{
    const marker=join(installRoot,'active-research.json'),saved=JSON.parse(readFileSync(marker));
    if(!saved.previous){
      renameSync(marker,join(installRoot,'.retained-'+randomUUID()+'.json'));
      console.log('The original launcher is selected. Research progress is retained.');
    }else{
      const previous=saved.previous;
      if(previous.manifestSha256)inspectResearchBundle(dirname(dirname(dirname(previous.entry))),previous.manifestSha256);
      else if(!existsSync(previous.entry))throw Error('Previous program files are unavailable.');
      const tmp=join(installRoot,'.restore-'+randomUUID()+'.json');
      writeFileSync(tmp,JSON.stringify(previous,null,2)+'\n',{flag:'wx',flush:true});
      replaceResearchFile(tmp,marker);
    }
  });
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [command,bundle,expected,install,session]=process.argv.slice(2);
  try{
    if(command==='apply'&&bundle&&expected&&install&&session){
      applyResearchBundle({bundle,expected,install:resolve(install),session:resolve(session),probe(program,progress){
        const status=program.endsWith(approvedEntry.replaceAll('/',sep))?['status',progress]:['status','--session',progress];
        const result=spawnSync(process.execPath,[program,...status],{encoding:'utf8',timeout:10000});
        if(result.status!==0||result.error)throw Error('Candidate status failed: '+(result.error?.message??result.stderr));
        JSON.parse(result.stdout);
      }});
      console.log('Package verified and selected. The previous program and checkpoint are retained.');
    }else if(command==='rollback'&&bundle&&expected){
      const installRoot=resolve(bundle),sessionRoot=resolve(expected);
      rollbackResearch(installRoot,sessionRoot);
    }else if(command==='latest'){
      const here=fileURLToPath(new URL('../../research-program.json',import.meta.url));
      const marker=expected&&join(resolve(expected),'active-research.json');
      const current=marker&&existsSync(marker)?JSON.parse(readFileSync(marker)).version:JSON.parse(readFileSync(here)).version;
      const url=bundle||'https://raw.githubusercontent.com/Sonjuwan/card-duel/codex/ai-autonomous-handoff/research-channel/latest.json';
      const response=await fetch(url,{signal:AbortSignal.timeout(10000)});
      if(!response.ok)throw Error('Research update channel unavailable: HTTP '+response.status);
      const info=await response.json();
      if(!version.test(info.version)||!hex.test(info.manifestSha256)||!hex.test(info.zipSha256)
          ||!Array.isArray(info.changes)||typeof info.download!=='string')throw Error('Invalid research channel information.');
      console.log(JSON.stringify({current,latest:info},null,2));
    }else if(command==='inspect'&&bundle&&expected){
    const {manifest}=inspectResearchBundle(bundle,expected);
    console.log(JSON.stringify({current:JSON.parse(readFileSync(new URL(manifest.approvedPool?'../../research-program.json':'../../package.json',import.meta.url))).version,
      candidate:manifest.version,changes:manifest.changes,catalog:manifest.catalogHash,rules:manifest.rulesHash},null,2));
    }else throw Error('Usage: research-update.mjs inspect <bundle> <trusted SHA-256> | apply <bundle> <trusted SHA-256> <install> <session> | rollback <install> <session> | latest');
  }catch(error){console.error(error.message);process.exitCode=1;}
}
