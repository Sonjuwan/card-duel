import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {autonomousStatus} from './research-autonomous.ts';

const [session='wayrune-research-session', mode]=process.argv.slice(2);
const directory=resolve(session);
const noOpen=session==='--no-open'||mode==='--no-open';
const progress=session==='--no-open'?resolve('wayrune-research-session'):directory;
const launcher=fileURLToPath(new URL('research-launch.mjs',import.meta.url));
const page=readFileSync(new URL('research-ui.html',import.meta.url),'utf8');
const script=readFileSync(new URL('research-ui-browser.js',import.meta.url));
const token=randomBytes(24).toString('hex');
let worker, workerError='', stopQueued=false;
function stop(){
  mkdirSync(progress,{recursive:true});
  writeFileSync(join(progress,'stop.flag'),'stop\n',{flush:true});
}
function tryStop(){
  if(stopQueued&&existsSync(join(progress,'research.lock'))){stop();stopQueued=false;}
}
const timer=setInterval(tryStop,150).unref();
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
      const marker=join(resolve('research-install'),'active-research.json');
      const selected=existsSync(marker)?JSON.parse(readFileSync(marker,'utf8')):undefined;
      return json(200,{...autonomousStatus(progress),...(selected?{program:selected.version}:{}),launching:!!worker,workerError,session:progress});
    }
    if(req.method!=='POST'||req.headers['x-wayrune-token']!==token)return json(404,{error:'요청을 찾을 수 없습니다.'});
    if(req.url==='/stop'){
      if(worker&&!existsSync(join(progress,'research.lock')))stopQueued=true;
      else stop();
      return json(202,{ok:true});
    }
    if(req.url==='/start'){
      let body='';
      for await(const chunk of req){body+=chunk;if(body.length>2048)return json(413,{error:'요청이 너무 큽니다.'});}
      const {minutes,cpuMinutes,experiments}=JSON.parse(body);
      const values=[minutes,cpuMinutes,experiments];
      if(values.some((v,i)=>!Number.isSafeInteger(v)||v<1||v>[1440,1440,30][i]))
        return json(400,{error:'자원 한도를 확인하세요.'});
      if(worker||existsSync(join(progress,'research.lock')))return json(409,{error:'이 원장을 사용 중입니다.'});
      workerError='';stopQueued=false;
      const child=spawn(process.execPath,[launcher,'start',progress,...values.map(String)],{windowsHide:true,stdio:['ignore','ignore','pipe']});
      worker=child;
      child.stderr.setEncoding('utf8').on('data',data=>{workerError=(workerError+data).slice(-2000);});
      child.once('error',error=>{workerError=error.message;});
      child.once('close',code=>{worker=undefined;stopQueued=false;if(code!==0&&!workerError)workerError='실행이 중단됐습니다. 저장 지점에서 다시 시작하세요.';});
      return json(202,{ok:true});
    }
    return json(404,{error:'요청을 찾을 수 없습니다.'});
  }catch(error){return json(500,{error:error.message});}
});
server.listen(0,'127.0.0.1',()=>{
  const url=`http://127.0.0.1:${server.address().port}/`;
  console.log('WAYRUNE research UI '+url);
  if(process.platform==='win32'&&!noOpen){
    const browser=spawn('cmd.exe',['/d','/c','start','',url],{stdio:'ignore',windowsHide:true});
    browser.once('error',()=>console.error('Open '+url));
    browser.unref();
  }
});
process.on('SIGINT',()=>{if(worker)stop();else server.close();});
server.on('close',()=>clearInterval(timer));
