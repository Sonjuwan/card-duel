import {closeSync,existsSync,mkdtempSync,mkdirSync,openSync,readFileSync,rmSync,unlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {hash,readPool,rulesHash} from './research-pool.ts';
import {officialPoolSourcePrefix,selectPool} from './research-session.ts';
import {newerVersion} from './research-online.mjs';

const officialGame='https://sonjuwan.github.io/card-duel/ui-preview/version.json';
const cardChannel='https://raw.githubusercontent.com/Sonjuwan/card-duel/codex/ai-combo-runtime/research-channel/card-pools/';
const versionPattern=/^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
const sha256=/^[a-f0-9]{64}$/;
const sha1=/^[a-f0-9]{40}$/;
type PoolDescriptor={schema:1;gameVersion:string;release:string;sourceCommit:string;cardVersion:string;
  catalogSha256:string;rosterSha256:string;rulesHash:string;activeCards:403};
type GameStamp={version:string;release:string};


async function download(url:string,limit:number,fetcher:typeof fetch){
  const response=await fetcher(url,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20_000)});
  if(!response.ok||!response.body)throw Error('공식 주소 응답 오류 (HTTP '+response.status+')');
  const chunks:Uint8Array[]=[];
  let count=0;
  for await(const part of response.body){
    if((count+=part.byteLength)>limit)throw Error('공식 카드 파일의 허용 크기를 넘었습니다.');
    chunks.push(part);
  }
  return Buffer.concat(chunks);
}

function gameStamp(raw:Buffer):GameStamp{
  const {version,release}=JSON.parse(raw.toString());
  if(typeof version!=='string'||!versionPattern.test(version)||typeof release!=='string'||!sha256.test(release))
    throw Error('정식 게임 배포 정보를 확인할 수 없습니다.');
  return {version,release};
}

function verifiedDescriptor(raw:Buffer):PoolDescriptor{
  const manifest=JSON.parse(raw.toString()) as PoolDescriptor;
  if(manifest?.schema!==1||typeof manifest.gameVersion!=='string'||!versionPattern.test(manifest.gameVersion)
    ||typeof manifest.cardVersion!=='string'||!manifest.cardVersion.startsWith('v')||!versionPattern.test(manifest.cardVersion.slice(1))
    ||typeof manifest.sourceCommit!=='string'||!sha1.test(manifest.sourceCommit)
    ||![manifest.release,manifest.catalogSha256,manifest.rosterSha256,manifest.rulesHash].every(value=>typeof value==='string'&&sha256.test(value))
    ||manifest.activeCards!==403)throw Error('승인 기본·오리지널 카드풀 목록을 확인할 수 없습니다.');
  return manifest;
}
const sourceOf=(info:PoolDescriptor)=>officialPoolSourcePrefix+'v'+info.gameVersion+':'+info.sourceCommit+':'+info.release;
function activePool(root:string){
  const pointer=join(root,'active-pool.json');
  if(!existsSync(pointer))return {...readPool().info,id:undefined};
  const {id}=JSON.parse(readFileSync(pointer,'utf8')) as {id:string};
  if(typeof id!=='string'||!sha256.test(id))throw Error('현재 카드 환경의 식별자가 올바르지 않습니다.');
  const {info}=JSON.parse(readFileSync(join(root,'environments',id,'environment.json'),'utf8')) as {info:ReturnType<typeof readPool>['info']};
  return {...info,id};
}

const isSamePool=(current:ReturnType<typeof activePool>,info:PoolDescriptor)=>current.version===info.cardVersion
  && current.catalogHash===info.catalogSha256&&current.rosterHash===info.rosterSha256&&current.rulesHash===info.rulesHash;

export function officialCardSource(fetcher:typeof fetch=fetch){
  return {
    async latest(){
      const game=gameStamp(await download(officialGame,8192,fetcher));
      const info=verifiedDescriptor(await download(cardChannel+'latest.json',16384,fetcher));
      return {game,info};
    },
    async data(info:PoolDescriptor){
      const [cards,roster]=await Promise.all([
        download('https://raw.githubusercontent.com/Sonjuwan/card-duel/'+info.sourceCommit+'/data/cards/'+info.cardVersion+'.json',4*1024*1024,fetcher),
        download(cardChannel+'roster-'+info.rosterSha256+'.json',1024*1024,fetcher),
      ]);
      if(hash(cards)!==info.catalogSha256||hash(roster)!==info.rosterSha256)
        throw Error('다운로드한 카드 정의 또는 편성의 SHA-256이 다릅니다.');
      return {cards,roster};
    },
  };
}
type CardSource=ReturnType<typeof officialCardSource>;
type CardView={gameVersion?:string;cardVersion?:string;state:'current'|'available'|'pending'|'incompatible'|'older'};

function review(current:ReturnType<typeof activePool>,game:GameStamp,info:PoolDescriptor):CardView{
  const observed={gameVersion:'v'+game.version};
  if(game.version!==info.gameVersion||game.release!==info.release)return {...observed,state:'pending'};
  if(rulesHash!==info.rulesHash)return {...observed,cardVersion:info.cardVersion,state:'incompatible'};
  if(isSamePool(current,info))return {...observed,cardVersion:info.cardVersion,state:'current'};
  if(newerVersion(current.version.slice(1),info.cardVersion.slice(1)))return {...observed,cardVersion:info.cardVersion,state:'older'};
  return {...observed,cardVersion:info.cardVersion,state:'available'};
}

export async function officialCardStatus(root:string,source:CardSource){
  const {game,info}=await source.latest();
  return review(activePool(root),game,info);
}

export async function synchronizeOfficialCards(root:string,source:CardSource,save:()=>Promise<unknown>){
  const {game,info}=await source.latest();
  const previous=activePool(root), status=review(previous,game,info);
  if(status.state!=='available')return {...status,changed:false};

  const {cards,roster}=await source.data(info);
  // Validate all data while the old research can still run.
  const staging=mkdtempSync(join(tmpdir(),'wayrune-card-pool-'));
  try{
    const files={catalog:join(staging,'catalog.json'),roster:join(staging,'roster.json')};
    writeFileSync(files.catalog,cards);
    writeFileSync(files.roster,roster);
    const pool=readPool(files);
    if(pool.info.version!==info.cardVersion||pool.info.activeCards!==info.activeCards
      ||pool.info.catalogHash!==info.catalogSha256||pool.info.rosterHash!==info.rosterSha256)
      throw Error('승인 카드 버전·편성의 검증 값이 배포 목록과 다릅니다.');

    await save();
    mkdirSync(root,{recursive:true});
    const lock=join(root,'research.lock');
    const lease=openSync(lock,'wx'); // Same lock as the worker, including processes launched by CMD.
    try{
      writeFileSync(lease,String(process.pid),{flush:true});
      const current=activePool(root);
      if(isSamePool(current,info))return {...status,state:'current' as const,changed:false};
      if(current.id!==previous.id)throw Error('다른 창에서 카드 환경이 바뀌었습니다. 다시 동기화하세요.');
      const selected=selectPool(root,pool,undefined,sourceOf(info),true);
      return {...status,state:'current' as const,changed:true,id:selected.id,changedDefinitions:selected.changes.length};
    }finally{
      closeSync(lease);
      unlinkSync(lock);
    }
  }finally{
    rmSync(staging,{recursive:true,force:true});
  }
}
