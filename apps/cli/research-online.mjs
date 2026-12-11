import {spawn,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {closeSync,existsSync,mkdirSync,mkdtempSync,openSync,readFileSync,rmSync,unlinkSync,writeFileSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {applyResearchBundle,inspectResearchBundle,rollbackResearch} from './research-update.mjs';
import {extractResearchZip} from './research-zip.mjs';

const official='https://raw.githubusercontent.com/Sonjuwan/card-duel/codex/ai-combo-runtime/research-channel/';
const maxArchive=32*1024*1024;
const hash=value=>createHash('sha256').update(value).digest('hex');
const semver=/^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
const read=path=>JSON.parse(readFileSync(path,'utf8'));

export function newerVersion(candidate,current){
  if(!semver.test(candidate)||!semver.test(current))return false;
  const comparison=candidate.split('.').map((value,i)=>Number(value)-Number(current.split('.')[i])).find(Boolean);
  return comparison>0;
}
async function bytesAt(url,limit,fetcher){
  const response=await fetcher(url,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(45_000)});
  if(!response.ok||!response.body)throw Error('다운로드 중 HTTP '+response.status+' 오류가 발생했습니다.');
  const chunks=[];let count=0;
  for await(const chunk of response.body){
    if((count+=chunk.length)>limit)throw Error('다운로드 크기 한도를 초과했습니다.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
export function updateSource(fetcher=fetch){
  return {
    async latest(){
      const info=JSON.parse((await bytesAt(official+'latest.json',16000,fetcher)).toString('utf8'));
      if(!semver.test(info.version)||!Array.isArray(info.changes)||!info.changes.length||info.changes.length>20
          ||!info.changes.every(line=>typeof line==='string'&&line.trim().length>0&&line.length<=300)
          ||!['manifestSha256','zipSha256'].every(key=>/^[a-f0-9]{64}$/.test(info[key]))
          ||info.download!==official+'Wayrune-AI-Research-'+info.version+'.zip')throw Error('공식 연구 채널의 목록을 확인할 수 없습니다.');
      return info;
    },
    async download(info){return bytesAt(info.download,maxArchive,fetcher);},
  };
}
function probe(program,session){
  const result=spawnSync(process.execPath,[program,'status',session],{encoding:'utf8',windowsHide:true,timeout:15000});
  if(result.error||result.status!==0)throw Error('설치 후보의 상태 확인에 실패했습니다. '+(result.error?.message??result.stderr));
  JSON.parse(result.stdout);
}
export async function openResearchUI(program,{root,session,resume,open=false}){
  const ui=join(dirname(program),'research-ui.mjs');
  const child=spawn(process.execPath,[ui,session,open?'':'--no-open',...(resume?['--resume',JSON.stringify(resume)]:[])],
    {cwd:root,detached:true,windowsHide:true,stdio:['ignore','pipe','pipe']});
  let detail='';
  child.stderr.on('data',data=>{detail=(detail+data).slice(-1500);});
  try{
    return await new Promise((done,fail)=>{
      const timer=setTimeout(()=>fail(Error('새 연구기 시작 응답이 없습니다.')),18000);
      child.once('error',error=>{clearTimeout(timer);fail(error);});
      child.once('close',code=>{clearTimeout(timer);fail(Error('새 연구기가 종료됐습니다. '+code+' '+detail));});
      let buffer='';
      child.stdout.on('data',data=>{
        buffer=(buffer+data).slice(-2000);
        const match=buffer.match(/WAYRUNE research UI (http:\/\/127\.0\.0\.1:\d+\/)/);
        if(match){clearTimeout(timer);done(match[1]);}
      });
    });
  }catch(error){child.kill();throw error;}
  finally{child.stdout.destroy();child.stderr.destroy();child.unref();}
}
export async function installOnline({root,session,current,source=updateSource(),progress=()=>{},quiesce,open=false,launcher=openResearchUI}){
  root=resolve(root);session=resolve(session);
  const install=join(root,'research-install'),marker=join(install,'active-research.json');
  mkdirSync(install,{recursive:true});
  const lock=join(install,'online-update.lock');
  let lease;
  try{lease=openSync(lock,'wx');}
  catch(error){if(error.code==='EEXIST')throw Error('다른 업데이트가 진행 중입니다.');throw error;}
  let stage,activated=false;
  try{
    writeFileSync(lease,String(process.pid),{flush:true});
    progress('확인 중');
    const info=await source.latest();
    const version=existsSync(marker)?read(marker).version:current;
    if(!newerVersion(info.version,version))throw Error('이미 최신 연구기입니다.');
    progress('받는 중');
    const bytes=await source.download(info);
    if(hash(bytes)!==info.zipSha256)throw Error('다운로드 ZIP의 SHA-256이 일치하지 않습니다.');
    stage=mkdtempSync(join(install,'.download-'));
    progress('설치 파일 확인 중');
    extractResearchZip(bytes,stage);
    const verified=inspectResearchBundle(stage,info.manifestSha256);
    if(verified.manifest.version!==info.version||!verified.manifest.files['apps/cli/research-ui.mjs'])
      throw Error('배포 목록과 연구 프로그램 버전이 일치하지 않습니다.');
    progress('저장 중');
    const resume=await quiesce?.();
    progress('설치 중');
    applyResearchBundle({bundle:stage,expected:info.manifestSha256,install,session,probe});
    activated=true;
    progress('새 버전 시작 중');
    const url=await launcher(read(marker).entry,{root,session,resume,open});
    progress('완료');
    return {version:info.version,url};
  }catch(error){
    if(activated){
      try{rollbackResearch(install,session);}
      catch(rollback){throw Error(error.message+' 이전 버전 전환 확인 필요: '+rollback.message);}
    }
    throw error;
  }finally{
    try{if(stage)rmSync(stage,{recursive:true,force:true,maxRetries:4,retryDelay:100});}
    finally{closeSync(lease);unlinkSync(lock);}
  }
}
export async function requestSavedStop(session){
  const lock=join(session,'research.lock'),deadline=Date.now()+120_000;
  if(existsSync(lock))writeFileSync(join(session,'stop.flag'),'update\n',{flush:true});
  while(existsSync(lock)&&Date.now()<deadline)await delay(125);
  if(existsSync(lock))throw Error('연구가 아직 저장 중입니다. 잠금이 해제되면 업데이트를 다시 시작하세요.');
}
