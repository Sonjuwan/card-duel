import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {setTimeout} from 'node:timers/promises';
import {autonomousStatus,canResumeAutonomous} from './research-autonomous.ts';
import {researchSync} from './research-github.mjs';
import {officialCardSource,officialCardStatus,synchronizeOfficialCards} from './research-card-sync.ts';
import {validateBudget} from './research-budget.mjs';
import {installOnline,newerVersion,requestSavedStop,updateSource} from './research-online.mjs';

const launcher=fileURLToPath(new URL('research-launch.mjs',import.meta.url));
const page=readFileSync(new URL('research-ui.html',import.meta.url),'utf8');
const script=readFileSync(new URL('research-ui-browser.js',import.meta.url));
const program=JSON.parse(readFileSync(new URL('../../research-program.json',import.meta.url),'utf8')).version;
const errorText=error=>error instanceof Error?error.message:String(error);

export function startResearchUI({root=process.cwd(),session='wayrune-research-session',noOpen=false,source=updateSource(),cardSource=officialCardSource(),resume,relaunch,syncOptions}={}){
  const progress=resolve(root,session),token=randomBytes(24).toString('hex'),lock=join(progress,'research.lock');
  const sync=researchSync(progress,syncOptions);
  const syncTimer=setInterval(()=>void sync.tick(),6000).unref();
  void sync.tick();
  const installLock=join(root,'research-install','online-update.lock');
  let run,workerError='',stopQueued=false, notice='',updating=false,upgrade={state:'준비'},cardSyncing=false,cardSync={state:'idle'};
  function stop(){
    mkdirSync(progress,{recursive:true});
    if(run&&!existsSync(lock))stopQueued=true;
    else writeFileSync(join(progress,'stop.flag'),'stop\n',{flush:true});
  }
  const timer=setInterval(()=>{
    if(stopQueued&&existsSync(lock)){stopQueued=false;stop();}
  },100).unref();
  function start(budget){
    if(cardSyncing||run||existsSync(lock)||existsSync(installLock))throw Error('이 원장 또는 설치를 사용 중입니다.');
    workerError='';stopQueued=false;notice='';
    const child=spawn(process.execPath,[launcher,'start',progress,String(budget.minutes??'unlimited'),String(budget.cpuMinutes),String(budget.experiments)],
      {cwd:root,windowsHide:true,stdio:['ignore','ignore','pipe']});
    const closed=new Promise(done=>child.once('close',done));
    run={child,closed};
    child.stderr.setEncoding('utf8').on('data',data=>{workerError=(workerError+data).slice(-2000);});
    child.once('error',error=>{workerError=error.message;});
    child.once('close',code=>{run=undefined;stopQueued=false;if(code!==0&&!workerError)workerError='실행이 중단됐습니다. 저장 기록을 확인하세요.';});
  }
  async function savedResume(){
    if(!run&&!existsSync(lock))return null;
    const owned=run;
    if(owned){
      stop();
      await Promise.race([owned.closed,setTimeout(120_000,null,{ref:false})]);
    }else await requestSavedStop(progress);
    if(run||existsSync(lock))throw Error('연구가 아직 저장 중입니다.');
    const state=autonomousStatus(progress);
    return state.progress?.reason==='사용자 요청'?state.progress.remaining??null:null;
  }
  const server=createServer(async (req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'");
    const json=(code,value)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(value));};
    try{
      if(req.headers.host!==`127.0.0.1:${server.address().port}`)return json(403,{error:'로컬 연구기 주소가 일치하지 않습니다.'});
      if(req.method==='GET'&&req.url==='/'){
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(page.replace('%%TOKEN%%',token));return;
      }
      if(req.method==='GET'&&req.url==='/app.js'){
        res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});res.end(script);return;
      }
      if(req.method==='GET'&&req.url==='/status'){
        return json(200,{...autonomousStatus(progress),program,launching:!!run,workerError,notice,session:progress,updating,upgrade,cardSyncing,cardSync,sync:sync.status()});
      }
      if(req.method==='GET'&&req.url==='/official-cards'){
        try{return json(200,await officialCardStatus(progress,cardSource));}
        catch(error){return json(502,{error:'공식 카드풀을 확인하지 못했습니다. '+errorText(error)});}
      }
      if(req.method==='GET'&&req.url==='/updates'){
        const info=await source.latest();
        return json(200,{current:program,latest:info.version,changes:info.changes,available:newerVersion(info.version,program)});
      }
      if(req.method!=='POST'||req.headers['x-wayrune-token']!==token)return json(404,{error:'요청을 찾을 수 없습니다.'});
      if(req.url==='/github/connect'){
        let body='';
        for await(const chunk of req){body+=chunk;if(body.length>2048)return json(413,{error:'요청이 너무 큽니다.'});}
        try{
          const {repository,credential}=JSON.parse(body);
          await sync.connect(repository,credential);
          return json(202,{ok:true});
        }catch(error){return json(400,{error:errorText(error)});}
      }
      if(req.url==='/github/retry'){void sync.tick();return json(202,{ok:true});}
      if(req.url==='/official-cards/sync'){
        if(cardSyncing||updating||upgrade.url||existsSync(installLock))return json(409,{error:'다른 업데이트 또는 동기화가 진행 중입니다.'});
        cardSyncing=true;cardSync={state:'checking'};
        void synchronizeOfficialCards(progress,cardSource,()=>{
          cardSync={state:'saving'};
          return savedResume();
        }).then(result=>{
          cardSync=result;
          if(result.changed)notice='이전 대진을 보관했습니다. [연구 시작]을 누르면 새 카드풀의 기준선을 측정합니다.';
        }).catch(error=>{cardSync={state:'error',error:'카드풀 동기화에 실패했습니다. '+errorText(error)};})
          .finally(()=>{cardSyncing=false;});
        return json(202,{ok:true});
      }
      if(req.url==='/stop'){stop();return json(202,{ok:true});}
      if(req.url==='/update'){
        if(cardSyncing||updating||upgrade.url)return json(409,{error:'이미 업데이트를 요청했습니다.'});
        updating=true;upgrade={state:'확인 중'};
        void installOnline({root,session:progress,current:program,source,quiesce:savedResume,launcher:relaunch,progress:state=>{upgrade={state};}})
          .then(({version,url})=>{upgrade={state:'완료',version,url};setTimeout(15000,null,{ref:false}).then(()=>server.close());})
          .catch(error=>{upgrade={state:'실패',error:errorText(error)};}).finally(()=>{updating=false;});
        return json(202,{ok:true});
      }
      if(req.url==='/start'){
        if(cardSyncing||updating||upgrade.url||run||existsSync(lock)||existsSync(installLock))return json(409,{error:'이 원장을 사용 중입니다.'});
        if(autonomousStatus(progress).requiresCardSync)return json(409,{error:'전투 규칙이 바뀌었습니다. [최신 정식 카드 동기화]를 먼저 누르세요.'});
        let body='';
        for await(const chunk of req){body+=chunk;if(body.length>2048)return json(413,{error:'요청이 너무 큽니다.'});}
        let budget;
        try{budget=validateBudget(JSON.parse(body));}catch(error){return json(400,{error:errorText(error)});}
        start(budget);
        return json(202,{ok:true});
      }
      return json(404,{error:'요청을 찾을 수 없습니다.'});
    }catch(error){return json(500,{error:errorText(error)});}
  });
  const onInterrupt=()=>{if(run)stop();else server.close();};
  process.on('SIGINT',onInterrupt);
  server.on('close',()=>{clearInterval(timer);clearInterval(syncTimer);sync.close();process.off('SIGINT',onInterrupt);});
  server.listen(0,'127.0.0.1',()=>{
    const url=`http://127.0.0.1:${server.address().port}/`;
    console.log('WAYRUNE research UI '+url);
    if(process.platform==='win32'&&!noOpen){
      const browser=spawn('cmd.exe',['/d','/c','start','',url],{stdio:'ignore',windowsHide:true});
      browser.once('error',()=>console.error('Open '+url));
      browser.unref();
    }
    if(resume&&canResumeAutonomous(progress)){
      void (async()=>{
        while(existsSync(installLock))await setTimeout(100);
        try{start(validateBudget(resume,{resume:true}));notice='업데이트 전 대진을 저장 지점부터 이어갑니다.';}
        catch(error){notice='저장된 대진은 대기 중입니다. '+errorText(error);}
      })();
    }else if(resume)notice='비교 조건이 바뀌었습니다. 이전 버전에 기존 대진을 보관했습니다. 새 실험은 [연구 시작]으로 진행합니다.';
  });
  return server;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const args=process.argv.slice(2),resume=args.indexOf('--resume');
  startResearchUI({session:args[0]?.startsWith('--')?undefined:args[0],noOpen:args.includes('--no-open'),
    resume:resume<0?undefined:JSON.parse(args[resume+1])});
}
