import {spawn} from 'node:child_process';
import {replaceResearchFile} from './research-files.mjs';
import {randomUUID} from 'node:crypto';
import {closeSync,existsSync,mkdirSync,openSync,readFileSync,readdirSync,renameSync,unlinkSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {cardRoles} from '../../packages/engine/src/deck-strategies.ts';
import type {Deck} from '../../packages/engine/src/index.ts';
import {checkResearchDeck,hash,policyHash,readPool,rulesHash} from './research-pool.ts';
import type {ResearchPool} from './research-pool.ts';

const read=<T>(path:string):T=>JSON.parse(readFileSync(path,'utf8'));
export function atomic(path:string,data:unknown){
  const stage=path+'.'+randomUUID()+'.tmp';
  writeFileSync(stage,JSON.stringify(data,null,2)+'\n',{flag:'wx',flush:true});
  replaceResearchFile(stage,path);
}

type Inventory={policies?:unknown;roles?:unknown;scenarios?:unknown;hypotheses?:unknown;decks?:Record<string,Deck>};
type Env={id:string;info:ResearchPool['info'];parent?:string;source?:string; inventory:Inventory;
  changes:{id:string;kind:string}[];decks:Record<string,{deck:Deck;state:'ready'|'rebuild';reason?:string}>;roles:Record<string,ReturnType<typeof cardRoles>>};
const dir=(root:string,id:string)=>join(root,'environments',id);
const load=(root:string,id:string)=>read<Env>(join(dir(root,id),'environment.json'));
const pathFor=(folder:string)=>({catalog:join(folder,'catalog.json'),roster:join(folder,'roster.json')});
const current=(root:string)=>existsSync(join(root,'active-pool.json'))?read<{id:string}>(join(root,'active-pool.json')).id:undefined;

export const officialPoolSourcePrefix='official-pool:';
export const isOfficialPoolTransition=(source?:string)=>source?.startsWith(officialPoolSourcePrefix)??false;

export function selectPool(root:string,pool:ResearchPool,inventory?:Inventory,source?:string,underLease=false){
  if(!underLease&&existsSync(join(root,'research.lock')))throw Error('Stop research before changing the active card environment.');
  const previous=current(root),folder=dir(root,pool.id),paths=pathFor(folder);
  const previousEnv=previous?load(root,previous):undefined;
  const priorFiles=previousEnv?pathFor(dir(root,previousEnv.id)):undefined;
  const ancestor=priorFiles?{cards:read<ResearchPool['cards']>(priorFiles.catalog),
    active:new Set(read<ResearchPool['roster']>(priorFiles.roster).cardIds)}:undefined;
  const carried=inventory??previousEnv?.inventory??read<Inventory>(fileURLToPath(new URL('../../data/designs/dec10-base/research-inventory.json',import.meta.url)));
  if(!existsSync(join(folder,'environment.json'))){
    mkdirSync(folder,{recursive:true});
    if(!existsSync(paths.catalog))writeFileSync(paths.catalog,pool.raw,{flag:'wx',flush:true});
    const initial=pool.roster;
    if(!existsSync(paths.roster))writeFileSync(paths.roster,pool.rosterBytes??JSON.stringify(initial),{flag:'wx',flush:true});
    if(readPool(paths).id!==pool.id)throw Error('Saved pool bytes do not match the requested patch.');
    const defs=new Map(pool.cards.map(card=>[card.id,card]));
    const earlier=new Map(ancestor?.cards.map(card=>[card.id,card]));
    const changes=[...new Set([...earlier.keys(),...defs.keys()])].flatMap(id=>{
      const old=earlier.get(id), next=defs.get(id);
      const membership=ancestor?.active.has(id)!==pool.active.has(id);
      if(!old||!next)return [{id,kind:!old?'added':'removed'}];
      if(membership)return [{id,kind:pool.active.has(id)?'activated':'retired'}];
      if(JSON.stringify(old)!==JSON.stringify(next))return [{id,kind:pool.active.has(id)?'changed':'support-definition-changed'}];
      return [];
    });
    const decks:Env['decks']={};
    for(const [name,deck] of Object.entries(carried.decks??{})){
      try{checkResearchDeck(pool,deck);decks[name]={deck,state:'ready'};}
      catch(error){decks[name]={deck,state:'rebuild',reason:error instanceof Error?error.message:String(error)};}
    }
    const roles=Object.fromEntries([...pool.active].map(id=>[id,cardRoles(pool.catalog[id],pool.catalog)]));
    atomic(join(folder,'environment.json'),{id:pool.id,info:pool.info,parent:previous,source:source??previous,
      inventory:carried,changes,roles,decks} satisfies Env);
  }
  if(previous!==pool.id){
    const history=join(root,'transitions');
    mkdirSync(history,{recursive:true});
    atomic(join(history,Date.now()+'-'+randomUUID()+'.json'),{from:previous,to:pool.id,program:pool.info.programVersion,policy:policyHash,
      rulesChanged:previousEnv?previousEnv.info.rulesHash!==rulesHash:false,
      performance:'remeasure A, then B/C/D',historicalEvidence:'retain in original environment'});
    atomic(join(root,'active-pool.json'),{id:pool.id});
  }
  return load(root,pool.id);
}

type Stage={name:string;phase?:string;mode?:string;seed:number;repeats?:number};
const initial:Stage[]=[{name:'baseline',phase:'a',seed:100010},{name:'roles',phase:'ab',seed:120010},{name:'draw',phase:'ac',seed:320010},
  {name:'baseline-and-candidates',phase:'all',mode:'holdout',seed:931221}];
const gameFile=(work:string,name:string)=>join(work,name+'.jsonl');
const alive=(pid:number)=>{try{process.kill(pid,0);return true;}catch(error){return (error as NodeJS.ErrnoException).code!=='ESRCH';}};
export function recoverLock(path:string){
  if(!existsSync(path))return false;
  const pid=Number(readFileSync(path,'utf8'));
  if(!Number.isSafeInteger(pid)||pid<=0||alive(pid))throw Error('Lock owner is active or cannot be verified: '+path);
  renameSync(path,path+'.recovered-'+randomUUID());
  return true;
}

export async function runSession(root:string,batch=4,maxBatches=Infinity) {
  const id=current(root)??selectPool(root,readPool()).id;
  const folder=dir(root,id),paths=pathFor(folder);
  if(readPool(paths).id!==id)throw Error('Select the original engine version to resume this snapshot, or select a new patch.');
  const entry=fileURLToPath(new URL('four-policy-pilot.ts',import.meta.url));
  const runner=hash(Buffer.concat(['four-policy-pilot.ts','research-match.ts','research-pool.ts'].map(file=>readFileSync(new URL(file,import.meta.url)))));
  const work=join(folder,'runs',hash(policyHash+runner));
  mkdirSync(work,{recursive:true});
  const lock=join(root,'research.lock'),stop=join(root,'stop.flag');
  const lease=openSync(lock,'wx');
  writeFileSync(lease,String(process.pid),{flush:true});
  let childPid:number|undefined;
  try{
    if(existsSync(stop))unlinkSync(stop);
    const planPath=join(work,'plan.json');
    const plan=existsSync(planPath)?read<Stage[]>(planPath):initial.map(stage=>({...stage}));
    const pairPath=join(work,'inherited-pair.json');
    const ready=Object.values(load(root,id).decks).filter(item=>item.state==='ready').map(item=>item.deck);
    if(!existsSync(pairPath)&&ready.length>=2)atomic(pairPath,{candidate:ready[0],opponent:ready[1]});
    if(!existsSync(planPath)&&existsSync(pairPath)){
      plan.splice(1,0,{name:'inherited-baseline',phase:'a',mode:'inherited',seed:101010,repeats:4});
      plan.push({name:'inherited-validation',mode:'inherited',seed:994121,repeats:8});
    }
    if(!existsSync(planPath))atomic(planPath,plan);
    for(let cursor=0,count=0;count<maxBatches&&!existsSync(stop);){
      const stage=plan[cursor],report=join(work,stage.name+'.json'),checkpoint=gameFile(work,stage.name);
      const before=existsSync(report)?read<{target:number;newGames:number;reused:number}>(report):undefined;
      if(before&&before.target===before.newGames+before.reused){
        cursor++;
        if(cursor===plan.length){
          const ordering=['deck','cross'] as const;
          const previous=plan.at(-1)!;
          const evidence=read<{comparisons?:{delta:number|null;interval:number[]|null}[]}>(join(work,previous.name+'.json'));
          const promising=evidence.comparisons?.some(result=>result.delta!==null&&result.delta>=.02);
          const mode=previous.mode==='deck'&&promising?'cross':previous.mode==='holdout'&&promising?'holdout':ordering[0];
          const reason=mode==='deck'?'Current evidence does not isolate a useful policy gain. Measure a deck change with A held fixed.':mode==='cross'
            ?'Attribute the deck effect and policy interaction under the same opponent.':'Recheck all fixed-deck policies on a fresh reserved seed block.';
          plan.push({name:mode+'-'+cursor,mode,seed:1500000+cursor*210001});
          atomic(planPath,plan);
          atomic(join(work,'next.json'),{stage:plan.at(-1),reason,promotion:'unreviewed'});
        }
        continue;
      }
      if(existsSync(checkpoint+'.lock'))recoverLock(checkpoint+'.lock');
      const args=[entry,'--catalog',paths.catalog,'--roster',paths.roster,'--seed',String(stage.seed),'--batch',String(batch),
        '--checkpoint',checkpoint,'--stop-file',stop,'--phase',stage.phase??'all','--mode',stage.mode??'development',
        ...(stage.repeats?['--repeats',String(stage.repeats)]:[]),...(stage.mode==='inherited'?['--deck-pair',pairPath]:[])];
      const result=await new Promise<string>((done,failed)=>{
        const child=spawn(process.execPath,args,{stdio:['ignore','pipe','inherit']});
        childPid=child.pid;
        let output='';
        child.stdout.setEncoding('utf8').on('data',data=>{output+=data;});
        child.once('error',failed);child.once('close',code=>{
          childPid=undefined;
          if(code===0)done(output);else failed(Error('Research worker terminated. Resume from committed games.'));
        });
      });
      atomic(report,JSON.parse(result));
      count++;
    }
  }finally{
    if(childPid&&alive(childPid))process.kill(childPid);
    closeSync(lease);unlinkSync(lock);
  }
}
export function sessionStatus(root:string){
  const id=current(root);
  const environment=id?load(root,id):undefined;
  const folder=id?dir(root,id):undefined;
  const runs=folder&&existsSync(join(folder,'runs'))?readdirSync(join(folder,'runs')).map(run=>{
    const home=join(folder,'runs',run);
    return {id:run,reports:readdirSync(home).filter(name=>name.endsWith('.json')&&!name.endsWith('.plan.json')).map(name=>{
      const report=read<Record<string,unknown>>(join(home,name));
      if(!report.matches)return {name,...report};
      const {matches,...summary}=report;
      return {name,...summary,lastGame:(matches as unknown[]).at(-1)};
    })};
  }):[];
  return {active:id,info:environment?.info,parent:environment?.parent,source:environment?.source,
    imported:environment?Object.keys(environment.inventory):[],readyDecks:environment?.decks,
    remeasure:['A baseline','B/C/D matchup results','promotion'],running:existsSync(join(root,'research.lock')),runs};
}

async function main(){
  const [command,session='wayrune-research-session',first,second,inventory]=process.argv.slice(2),root=resolve(session);
  try{
    if(command==='status'){
      const {autonomousStatus}=await import('./research-autonomous.ts');
      console.log(JSON.stringify(autonomousStatus(root),null,2));
    }
    else if(command==='start'){
      const {runAutonomous,defaultBudget}=await import('./research-autonomous.ts');
      await runAutonomous(root,{
        minutes:first==='unlimited'?null:Number(first??defaultBudget.minutes),cpuMinutes:Number(second??defaultBudget.cpuMinutes),
        experiments:Number(inventory??defaultBudget.experiments),
      });
    }else if(command==='stop'){mkdirSync(root,{recursive:true});writeFileSync(join(root,'stop.flag'),'stop\n',{flush:true});}
    else if(command==='recover')console.log(recoverLock(join(root,'research.lock')));
    else if(command==='select'){
      if(!!first!==!!second)throw Error('Supply both catalog and roster for a patch.');
      const selected=selectPool(root,readPool(first&&second?{catalog:first,roster:second}:undefined),inventory?read<Inventory>(inventory):undefined,inventory);
      console.log(JSON.stringify({id:selected.id,info:selected.info,parent:selected.parent,changes:selected.changes.length}));
    }else throw Error('research-session.ts start|stop|status|recover|select [session-directory]');
  }catch(error){console.error(error instanceof Error?error.message:String(error));process.exitCode=1;}
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)void main();
