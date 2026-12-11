import {execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {hash,readPool,rulesHash} from '../apps/cli/research-pool.ts';

const [revision,output]=process.argv.slice(2);
if(!/^[a-f0-9]{40}$/.test(revision??'')||!output)
  throw Error('Usage: node scripts/stage-official-research-cards.mjs <reviewed official source commit> <fresh output directory>');
const repository='https://github.com/Sonjuwan/card-duel.git';
const published='https://sonjuwan.github.io/card-duel/ui-preview/version.json';
const git=(...args)=>execFileSync('git',args,{maxBuffer:16*1024*1024});
async function currentRelease(){
  const response=await fetch(published,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw Error('공식 게임 배포를 확인할 수 없습니다.');
  const {version,release}=await response.json();
  if(!/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(version)||!/^[a-f0-9]{64}$/.test(release))
    throw Error('공식 게임 배포 정보가 올바르지 않습니다.');
  return {version,release};
}
const {version:gameVersion,release}=await currentRelease();
const ref='refs/heads/release/v'+gameVersion;
if(git('ls-remote','--exit-code',repository,ref).toString().split(/\s+/)[0]!==revision)
  throw Error('준비한 소스가 현재 공개 버전에 해당하는 정식 브랜치와 다릅니다.');
git('fetch','--no-tags',repository,ref);

const show=file=>git('show',revision+':'+file);
const rulesFiles=git('ls-tree','--name-only',revision,'packages/engine/src/').toString().trim().split('\n')
  .filter(file=>file.endsWith('.ts')&&!/^bot(?:-.*)?\.ts$/.test(file.split('/').at(-1))).sort();
if(hash(rulesFiles.map(file=>hash(show(file))).join('\n'))!==rulesHash)
  throw Error('정식 전투 규칙이 연구기와 다릅니다. 호환 연구기에서 카드풀을 다시 검증하세요.');
const productionPool=show('apps/client/src/current-pool.ts').toString();
const cardVersion=productionPool.match(/import pack from '\.\.\/\.\.\/\.\.\/data\/cards\/(v\d+\.\d+\.\d+)\.json'/)?.[1];
if(!cardVersion)throw Error('정식 현재 카드풀에서 카탈로그 파일을 확인할 수 없습니다.');
const cards=show('data/cards/'+cardVersion+'.json');
const publicRoster=JSON.parse(show('data/designs/dec10-base/roster.json'));
const roster=Buffer.from(JSON.stringify({...publicRoster,version:cardVersion},null,2)+'\n');
const stage=mkdtempSync(join(tmpdir(),'wayrune-publish-card-pool-'));
try{
  const paths={catalog:join(stage,'catalog.json'),roster:join(stage,'roster.json')};
  writeFileSync(paths.catalog,cards);
  writeFileSync(paths.roster,roster);
  const pool=readPool(paths);
  if(pool.info.activeCards!==403)throw Error('승인 기본·오리지널 편성의 카드 수가 다릅니다.');
  const check=await currentRelease();
  if(check.version!==gameVersion||check.release!==release)throw Error('확인 중 정식 배포가 바뀌었습니다.');
  const info={schema:1,gameVersion,release,sourceCommit:revision,cardVersion,
    catalogSha256:pool.info.catalogHash,rosterSha256:pool.info.rosterHash,rulesHash,activeCards:pool.info.activeCards};
  const dir=resolve(output);
  mkdirSync(dir);
  writeFileSync(join(dir,'roster-'+info.rosterSha256+'.json'),roster,{flag:'wx'});
  writeFileSync(join(dir,'latest.json'),JSON.stringify(info,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify(info));
}finally{
  rmSync(stage,{recursive:true,force:true});
}
