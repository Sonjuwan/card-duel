import {readFileSync,writeFileSync} from 'node:fs';

const [output]=process.argv.slice(2);
if(!output)throw Error('Supply the one-time transition CMD destination.');
const modules=['research-bootstrap.mjs','research-online.mjs','research-update.mjs','research-files.mjs','research-zip.mjs'];
const payload=Buffer.from(JSON.stringify(Object.fromEntries(modules.map(name=>[name,readFileSync('apps/cli/'+name,'utf8')])))).toString('base64');
const chunks=payload.match(/.{1,2000}/g);
const script=[
  '@echo off','setlocal','chcp 65001 >nul','set "NODE_USE_ENV_PROXY=1"','cd /d "%~dp0"','if not exist research-program.json (echo Place this file in the existing Wayrune research installation and run it again. & exit /b 1)',
  'call check-node.cmd','if errorlevel 1 exit /b 1',
  ...chunks.map((chunk,i)=>`set "WAYRUNE_TRANSITION_${i}=${chunk}"`),
  'node -e "const f=require(\'node:fs\'),p=require(\'node:path\'),os=require(\'node:os\');const d=f.mkdtempSync(p.join(os.tmpdir(),\'wayrune-transition-\'));try{let s=\'\';for(let i=0;process.env[\'WAYRUNE_TRANSITION_\'+i];i++)s+=process.env[\'WAYRUNE_TRANSITION_\'+i];for(const [n,v] of Object.entries(JSON.parse(Buffer.from(s,\'base64\'))))f.writeFileSync(p.join(d,n),v);const r=require(\'node:child_process\').spawnSync(process.execPath,[p.join(d,\'research-bootstrap.mjs\'),process.cwd(),...process.argv.slice(1)],{stdio:\'inherit\'});process.exitCode=r.status??1}finally{f.rmSync(d,{force:true,recursive:true,maxRetries:4,retryDelay:100})}" %*',
  'if errorlevel 1 if not defined WAYRUNE_NO_BROWSER pause','exit /b %errorlevel%','',
];
writeFileSync(output,script.join('\r\n'));
