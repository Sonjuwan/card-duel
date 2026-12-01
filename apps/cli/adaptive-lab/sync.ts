import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { digest, durableFile, readSnapshot } from './history.ts';

const exec=promisify(execFile);
const ref='refs/heads/wayrune-research';
const safeSlug=/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9_.-]{1,100}$/;
type Target={slug:string;id:number;interval:number};
type Pending={target:Target;payload:string};
type Remote={url:string;verify:(write:boolean)=>Promise<void>;local?:boolean};

async function git(args:string[],cwd:string,signal?:AbortSignal,local=false) {
  const result=await exec('git',['-c','http.followRedirects=false',...args],{
    cwd,signal,timeout:45_000,maxBuffer:80*1024*1024,windowsHide:true,
    env:{...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'Never',GIT_ALLOW_PROTOCOL:local?'file':'https',
      GIT_AUTHOR_NAME:'Wayrune Research',GIT_AUTHOR_EMAIL:'research@wayrune.invalid',
      GIT_COMMITTER_NAME:'Wayrune Research',GIT_COMMITTER_EMAIL:'research@wayrune.invalid'},
  });
  return result.stdout;
}

async function credentials(cwd:string,slug:string,signal?:AbortSignal) {
  const output=await new Promise<string>((resolve,reject)=>{
    const child=spawn('git',['credential','fill'],{cwd,signal,windowsHide:true,
      env:{...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'Never'},stdio:['pipe','pipe','ignore']});
    const chunks:Buffer[]=[];
    child.stdout.on('data',chunk=>chunks.push(chunk));
    child.once('error',reject);
    const timeout=setTimeout(()=>child.kill(),15_000);
    child.once('close',code=>{
      clearTimeout(timeout);
      if (code===0) resolve(Buffer.concat(chunks).toString('utf8'));
      else reject(Error('기존 GitHub Git 자격 증명을 확인하세요.'));
    });
    child.stdin.on('error',()=>{});
    child.stdin.end('protocol=https\nhost=github.com\npath='+slug+'.git\n\n');
  });
  const password=output.split(/\r?\n/).find(line=>line.startsWith('password='))?.slice(9);
  if (!password) throw Error('Git 자격 증명에 GitHub 인증이 없습니다.');
  return password;
}

export async function githubRepository(cwd:string,slug:string,write:boolean,signal?:AbortSignal) {
  const [owner,name]=slug.split('/');
  if (!safeSlug.test(slug) || name==='.' || name==='..' || slug.toLowerCase()==='sonjuwan/card-duel') {
    throw Error('게임 저장소와 별개인 GitHub owner/repo를 입력하세요.');
  }
  const token=await credentials(cwd,slug,signal);
  const response=await fetch('https://api.github.com/repos/'+owner+'/'+name,{
    signal:signal?AbortSignal.any([signal,AbortSignal.timeout(15_000)]):AbortSignal.timeout(15_000),redirect:'error',
    headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json'},
  });
  if (!response.ok) throw Error('비공개 저장소 확인 실패 (GitHub '+response.status+'). 자격 증명과 권한을 확인하세요.');
  const repo=await response.json() as {id:number;private:boolean;visibility:string;full_name:string;permissions?:{push?:boolean;pull?:boolean}};
  if (repo.private!==true || repo.visibility!=='private' || repo.full_name.toLowerCase()!==slug.toLowerCase()
      || (write && repo.permissions?.push!==true)) {
    throw Error('정확히 지정된 별도 비공개 저장소와 쓰기 권한만 허용됩니다.');
  }
  return repo.id;
}

async function latest(cwd:string,remote:Remote,signal?:AbortSignal) {
  const expanded=(await git(['ls-remote','--get-url',remote.url],cwd,signal,remote.local)).trim();
  if(expanded!==remote.url) throw Error('Git URL 재작성 설정이 연구 저장소 주소를 바꿉니다.');
  const listed=await git(['ls-remote','--refs',remote.url,ref],cwd,signal,remote.local);
  if (!listed.trim()) return undefined;
  await git(['fetch','--no-tags',remote.url,ref],cwd,signal,remote.local);
  return (await git(['rev-parse','FETCH_HEAD'],cwd,signal,remote.local)).trim();
}

export async function publish(cwd:string,remote:Remote,raw:string,signal?:AbortSignal) {
  const content=readSnapshot(raw);
  const id=digest(raw);
  const path='snapshots/'+content.origin+'/'+id+'.json';
  const local=remote.local;
  for(let retry=0; retry<3; retry++) {
    await remote.verify(true);
    const parent=await latest(cwd,remote,signal);
    if(parent) {
      const matches=await git(['ls-tree',parent,'--',path],cwd,signal,local);
      if(matches) {
        const existing=await git(['show',parent+':'+path],cwd,signal,local);
        if(digest(existing)!==id) throw Error('원격 백업 파일이 같은 경로에서 충돌합니다.');
        return id;
      }
    }
    const staging=join(cwd,'payload.json');
    durableFile(staging,raw);
    const blob=(await git(['hash-object','-w','--',staging],cwd,signal,local)).trim();
    await git(['read-tree',parent ?? '--empty'],cwd,signal,local);
    await git(['update-index','--add','--cacheinfo','100644,'+blob+','+path],cwd,signal,local);
    const tree=(await git(['write-tree'],cwd,signal,local)).trim();
    const commit=(await git(['commit-tree',tree,...(parent?['-p',parent]:[]),'-m','Wayrune research snapshot '+id],cwd,signal,local)).trim();
    await remote.verify(true);
    await git(['config','--local','remote.wayrune.url',remote.url],cwd,signal,local);
    const pushUrl=(await git(['remote','get-url','--push','wayrune'],cwd,signal,local)).trim();
    if(pushUrl!==remote.url) throw Error('Git push URL이 지정한 연구 저장소와 일치하지 않습니다.');
    try {
      await git(['push','wayrune',commit+':'+ref],cwd,signal,local);
      return id;
    } catch(error) {
      if(signal?.aborted) throw error;
      if ((await latest(cwd,remote,signal))===parent) throw Error('Git 전송 실패. 연결과 쓰기 권한을 확인하세요.');
    }
  }
  throw Error('다른 PC의 업로드와 충돌했습니다. 잠시 뒤 다시 시도하세요.');
}

export async function download(cwd:string,remote:Remote,signal?:AbortSignal) {
  await remote.verify(false);
  const commit=await latest(cwd,remote,signal);
  if(!commit) throw Error('연구 백업 브랜치가 없습니다.');
  const names=(await git(['ls-tree','-r','--name-only',commit,'--','snapshots'],cwd,signal,remote.local)).trim().split('\n').filter(Boolean);
  const payloads:string[]=[];
  for(const name of names) {
    const match=/^snapshots\/([a-f0-9-]{36})\/([a-f0-9]{64})\.json$/.exec(name);
    if(!match) throw Error('원격 백업 경로가 손상됐습니다.');
    const raw=await git(['show',commit+':'+name],cwd,signal,remote.local);
    if(digest(raw)!==match[2] || readSnapshot(raw).origin!==match[1]) throw Error('원격 백업 무결성을 확인하지 못했습니다.');
    payloads.push(raw);
  }
  return payloads;
}

export class SyncQueue {
  private readonly testRemote?:{remote:Remote;id:number};
  private readonly dir:string;
  readonly repository:string;
  private readonly config:string;
  private readonly output:string;
  private target:Target|undefined;
  private active:Promise<void>|undefined;
  private controller:AbortController|undefined;
  private failure:string|null=null;
  private lastSuccess:string|null=null;
  private saved=new Map<string,number>();
  constructor(directory:string, privateForTests?:{remote:Remote;id:number}) {
    this.testRemote=privateForTests;
    this.dir=join(directory,'sync-queue');
    this.repository=join(directory,'sync-git');
    this.config=join(directory,'sync-target.json');
    this.output=join(directory,'sync-status.json');
    mkdirSync(this.dir,{recursive:true});
    mkdirSync(this.repository,{recursive:true});
    if(existsSync(this.config)) this.target=JSON.parse(readFileSync(this.config,'utf8')) ?? undefined;
    if(existsSync(this.output)) this.lastSuccess=JSON.parse(readFileSync(this.output,'utf8')).lastSuccess;
  }
  state() {
    const pending=this.files().filter(name=>name.startsWith(this.target?.id+'-')).length;
    return {enabled:!!this.target,slug:this.target?.slug ?? '',interval:this.target?.interval ?? 50,
      pending, otherPending:this.files().length-pending, active:!!this.active,lastSuccess:this.lastSuccess,failure:this.failure};
  }
  private files() { return readdirSync(this.dir).filter(name=>/^\d+-[a-f0-9]{64}\.json$/.test(name)); }
  private job(name:string):Pending { return JSON.parse(readFileSync(join(this.dir,name),'utf8')); }
  private remote(target:Target):Remote {
    if(this.testRemote) return this.testRemote.remote;
    return {url:'https://github.com/'+target.slug+'.git',verify:async write=>{
      if(await githubRepository(this.repository,target.slug,write,this.controller?.signal)!==target.id) {
        throw Error('설정 이후 GitHub 저장소 식별자가 달라졌습니다.');
      }
    }};
  }
  private async setup(signal?:AbortSignal) {
    if(!existsSync(join(this.repository,'.git'))) await git(['init','-q'],this.repository,signal);
  }
  async configure(slug:string,interval:number) {
    if(this.active) throw Error('현재 전송이 끝난 뒤 대상 설정을 바꾸세요.');
    if(!Number.isSafeInteger(interval)||interval<1||interval>100000) throw Error('백업 간격은 1~100,000경기입니다.');
    const id=this.testRemote?.id ?? await githubRepository(this.repository,slug,true);
    const target={slug,id,interval};
    durableFile(this.config,JSON.stringify(target));
    this.target=target;
    this.saved=new Map();
    this.failure=null;
  }
  disable() {
    this.controller?.abort();
    durableFile(this.config,'null');
    this.target=undefined;
  }
  enqueue(key:string,played:number,payload:()=>string,force=false) {
    if(!this.target || (!force && played-(this.saved.get(key)??0)<this.target.interval)) return;
    const raw=payload();
    if(Buffer.byteLength(raw)>64*1024*1024) throw Error('로컬 저장 완료 · Git 백업 크기 제한 64 MiB 초과');
    const id=this.target.id+'-'+digest(raw);
    const job=join(this.dir,id+'.json');
    if(!existsSync(job) && !existsSync(join(this.dir,id+'.sent'))) {
      durableFile(job,JSON.stringify({target:this.target,payload:raw}));
    }
    this.saved.set(key,played);
  }
  retry() {
    if(this.active || !this.target) return;
    const target=this.target;
    this.controller=new AbortController();
    const signal=this.controller.signal;
    this.active=(async()=>{
      try {
        await this.setup(signal);
        for(const name of this.files()) {
          if(signal.aborted) break;
          if(!name.startsWith(target.id+'-')) continue;
          const job=this.job(name);
          if(job.target.id!==target.id || name!==target.id+'-'+digest(job.payload)+'.json') throw Error('대기열 파일 무결성 검사 실패');
          await publish(this.repository,this.remote(target),job.payload,signal);
          const stamped=new Date().toISOString();
          durableFile(join(this.dir,name.replace(/\.json$/,'.sent')),stamped);
          this.lastSuccess=stamped;
          durableFile(this.output,JSON.stringify({lastSuccess:stamped}));
          rmSync(join(this.dir,name));
        }
        this.failure=null;
      } catch(error) {
        this.failure=error instanceof Error && !('code' in error) ? error.message :
          'Git 연결 또는 인증에 실패했습니다. 로컬 저장과 대기열을 보존했습니다.';
      }
    })().finally(()=>{this.active=undefined;this.controller=undefined;});
  }
  async restore(slug:string) {
    if(this.active) throw Error('현재 전송이 끝난 뒤 복원하세요.');
    const id=this.testRemote?.id ?? await githubRepository(this.repository,slug,false);
    await this.setup();
    return download(this.repository,this.remote({id,slug,interval:50}));
  }
  async settled() { await this.active; }
  async stop() {
    this.controller?.abort();
    await this.active;
  }
}
