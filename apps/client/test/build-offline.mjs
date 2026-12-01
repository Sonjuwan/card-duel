// Bundle the actual React game, its catalog, all card art and worker in one
// HTML file. No server or network is needed to open it after this build.
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const directory=resolve('dist/offline');
let html=readFileSync(resolve(directory,'offline.html'),'utf8');
const version=JSON.parse(readFileSync('package.json','utf8')).version;
if(typeof version!=='string'||!/^\d+\.\d+\.\d+$/.test(version))throw Error('Invalid release version');
html=html.replace('<title>WAYRUNE · 오프라인 솔로</title>',`<title>WAYRUNE v${version} · 오프라인 솔로</title>`);
let scripts=0,styles=0;
html=html.replace(/<script\b[^>]*\bsrc="([^"\r\n]+)"[^>]*><\/script>/g,(_,src)=>{
  if(!/^\.\/assets\/[\w.-]+\.js$/.test(src))throw Error(`Unexpected script: ${src}`);
  scripts++;return '<script type="module">'+readFileSync(resolve(directory,src),'utf8').replace(/<\/script/gi,'<\\/script')+'</script>';
});
html=html.replace(/<link\b[^>]*\bhref="([^"\r\n]+)"[^>]*>/g,(_,src)=>{
  if(!/^\.\/assets\/[\w.-]+\.css$/.test(src))throw Error(`Unexpected style: ${src}`);
  styles++;return '<style>'+readFileSync(resolve(directory,src),'utf8').replace(/<\/style/gi,'<\\/style')+'</style>';
});
if(scripts!==1||styles!==1)throw Error(`Expected 1 script and stylesheet; got ${scripts}, ${styles}`);
if(/url\(["']?(?:https?:|\/\/|\.\/assets)/.test(html))throw Error('External CSS resource left in offline game');
if(version==='0.342.0'){
  const {retainRunehall0341}=await import('../../../scripts/retain-runehall-0341.mjs');
  html=retainRunehall0341(html,process.env.RUNEHALL_0341_PUBLISHED_DIR);
}
if(version==='0.343.0'){
  const {retainRunehall0342}=await import('../../../scripts/retain-runehall-0342.mjs');
  html=retainRunehall0342(html,process.env.RUNEHALL_0342_PUBLISHED_DIR);
}
const icon='data:image/png;base64,'+readFileSync('apps/client/solo-app/icon-192.png').toString('base64');
html=html.replace('</head>',`<link id="runehall-favicon" rel="icon" type="image/png" href="${icon}"></head>`)
    .replace('<body>',`<body><div id="runehall-boot" role="status" style="position:fixed;inset:0;display:grid;place-content:center;justify-items:center;gap:12px;background:#121722;color:#f7e4ba;font:600 16px system-ui"><img width="76" height="76" src="${icon}" alt="">WAYRUNE 불러오는 중</div>`);
writeFileSync('solo-offline.html',html);
console.log(`Offline solo game written (${(Buffer.byteLength(html)/1024/1024).toFixed(2)} MiB): solo-offline.html`);
