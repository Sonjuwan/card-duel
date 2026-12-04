/* The build substitutes a content-derived cache identifier and asset digests. */
const release = {"id":"431269bde50e13d5f3361043502b2f060732f4f2bdb9896ee5213b83d8e396e4","version":"0.395.0","files":{"music-main.mp3":"0c6a3b14fdba63c0c4b229344d8f6df23e2d8c2fd5ec09517b95f09ac6c0d8b1","music-deck.mp3":"bbf04c5f66e735da8cb87b63b28ec39aa7f436373ac5d5aa51708b79600433c6","music-catalog.mp3":"4a65363ae16ea9c5e4526a59a97ed96ed027be498084f548d58428b30b85ba89","music-stage-01.mp3":"a995e77f58feabdd025c94181771ff7c02cc85d2e8f8d1e49937d676e8ace631","music-stage-02.mp3":"6beb8d66073257986ac907c414d639efec975bd0c21534a436de278f6f3b289f","music-stage-03.mp3":"fb34e9397daedef2b71b7da04360c902f758d4ac2658e6a48256f613ec0f98dd","music-stage-04.mp3":"c1dd1fb2909269c5cfdbb3d72c1e0c6d892df33d2bad769e81e4f815459ff40c","music-stage-05.mp3":"6df26a77579de179564b846ca5a543f4035b3c0bcba0b83cad92b33ffc057425","music-stage-06.mp3":"144d65ea18c8c2d3f82cb73a0b4725bfdc7bc499e3655f9521e94fc43bad2a17","music-stage-07.mp3":"dd046e90acf3a121bfd1da0fe78f0eaa45a4820d63c87ae46fab1e8024fef5e0","music-stage-08.mp3":"b644279b2515da9c304f1213f7563003032c24a3b4e7a22e837e598ffbc23402","music-stage-09.mp3":"521fa3e8126653f9daa4cafadf903312f15b52285ed8fb68300bb1f5ccc7c607","music-stage-10.mp3":"315dd39a54dac1a557f8481f16b30be372c692efde4aab14a455fac388c73c64","music-stage-11.mp3":"56adb1e1ffde016a10b52a25b4ab1f383eda29f0695edd0988002b98fd535460","music-stage-12.mp3":"55e6cc5f6f65ec04e66786212d05240a937f70f7c9ec7b7e40bc4b7ecaa2e93b","music-stage-13.mp3":"f8ffa4ca99e024af8ca368c1067cb822ddd65b6d7c4a8f36330c9efd293b316e","music-stage-14.mp3":"9f18fd44a0db97a21b34b4c3001dc6263664fd8fc2a1891c7fd3dd16c429184e","music-stage-15.mp3":"a4d94ca742984240048c1904a61bf5759dd28234b804bf72e75f0eb2aafc08de","game.js":"1934c66402573d360bdab440e637d6cf4a5571ccb1d52caf0d4c4045a905f331","game.css":"af2d1d471583cc079a6d6df2d0794af46a295530a3dbabd40e8c08af2984d744","manifest.webmanifest":"33157d32a642993fafa17e4fe37ac0c3b753cbe11a0904415cb18dcab2fa6e0f","register.js":"5d520305eda39fc7693ff5517f0528b9cebc37647e1cdeb2de6e5444065cf80d","icon-192.png":"86c0051b33bdc477c1eec264ded9040dea066f26442e49277933d876acbe9d8c","icon-512.png":"a172217aecad11a3d1be37cb9129aad85408fccc0626bdfbcd1979aa15d92931","index.html":"adb8aaddf5f72c0f26aa7ff0d2c8faa47f8c3a878b2e296518e0578682acbca7"}};
const prefix = 'card-duel-solo-app:' + self.registration.scope + ':';
const cacheName = prefix + release.id;
const url = path => new URL(path, self.registration.scope).href;
const musicFile = path=>Object.hasOwn(release.files,'music-stage-01.mp3')&&/^music-(main|deck|catalog|stage-[0-9]{2})\.mp3$/.test(path);
const assets = new Map(Object.entries(release.files).filter(([path])=>!musicFile(path)).map(([path,hash])=>[url(path),hash]));
const music = new Map(Object.entries(release.files).filter(([path])=>musicFile(path)).map(([path,hash])=>[url(path),hash]));
const musicCacheName=prefix+'chapter-music';
const musicDownloads=new Map();
const app = url('index.html');
const root = url('./');
// Verification lasts only for this worker process. A restarted worker checks
// each cached response on first use before serving it.
const checkedCache=new Set();
const pointerCache=prefix+'active-pointer';
const pointerKey=url('__card-duel-active-release__');
async function responseMatches(response,hash) {
  if(!response?.ok||response.redirected)return false;
  const bytes=await response.clone().arrayBuffer();
  const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
  return actual===hash;
}
async function verifiedResponse(path,hash) {
  const response = await fetch(path,{cache:'reload'});
  if(!await responseMatches(response,hash))throw Error('Offline asset integrity mismatch or unavailable');
  return response;
}
async function reportInstall(done) {
  try{
    const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    for(const client of windows)try{client.postMessage({type:'card-duel-cache-progress',release:release.id,done,all:assets.size});}catch{}
  }catch{/* Install integrity never depends on notification support. */}
}

async function activeReleaseCache(names) {
  if(!names.includes(pointerCache))return undefined;
  try{
    const pointer=await (await caches.open(pointerCache)).match(pointerKey);
    const active=await pointer?.text();
    if(active&&active!==cacheName&&active.startsWith(prefix)&&
       /^[a-f0-9]{64}$/.test(active.slice(prefix.length))&&names.includes(active))
      return await caches.open(active);
  }catch{/* An unavailable or corrupt cache pointer must not block installation. */}
}
async function reusableAsset(cache,path,hash) {
  if(!cache)return undefined;
  try{
    const response=await cache.match(path);
    if(await responseMatches(response,hash))return response;
  }catch{/* The normal network and integrity path can recover this asset. */}
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const names=await caches.keys();
    const existed=names.includes(cacheName);
    const activeCache=await activeReleaseCache(names);
    const cache = await caches.open(cacheName);
    let done=0;
    try {
      // Do not activate a partial/mixed release from an interrupted patch.
      for (const [path, hash] of assets) {
        // Exact-release reinstalls can recover offline using verified assets.
        // Never delete an already existing complete cache on network failure.
        if(existed){
          const cached=await cache.match(path);
          if(cached&&await responseMatches(cached,hash)){await reportInstall(++done);continue;}
          if(cached)await cache.delete(path);
        }
        const reused=await reusableAsset(activeCache,path,hash);
        await cache.put(path,reused??await verifiedResponse(path,hash));
        await reportInstall(++done);
      }
      // Installation just verified every response placed in this release.
      // A restarted worker has an empty set and still checks on first use.
      for(const path of assets.keys())checkedCache.add(path);
    } catch (error) { if(!existed)await caches.delete(cacheName); throw error; }
    // No skipWaiting: do not replace the version beneath an active game.
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    // Delete only a known previous active release. A different cache may
    // belong to another installing/waiting patch, not an obsolete version.
    // Legacy releases lack the pointer; retain their cache on first migration.
    try{
      const meta=await caches.open(pointerCache),old=await meta.match(pointerKey),previous=old?await old.text():null;
      await meta.put(pointerKey,new Response(cacheName));
      if(previous&&previous!==cacheName&&previous.startsWith(prefix)&&/^[a-f0-9]{64}$/.test(previous.slice(prefix.length)))await caches.delete(previous);
    }catch{/* Cache bookkeeping failure must not invalidate a ready release. */}
    await self.clients.claim();
  })());
});
async function completeMusic(address){
  const hash=music.get(address);
  const cache=await caches.open(musicCacheName).catch(()=>null);
  const cached=await cache?.match(address);
  if(cached&&await responseMatches(cached,hash))return cached;
  if(cached)await cache.delete(address);
  const response=await verifiedResponse(address,hash);
  try{await cache?.put(address,response.clone());}catch{/* Playback can continue if storage is full. */}
  return response;
}
async function musicResponse(address,range){
  let pending=musicDownloads.get(address);
  if(!pending){
    pending=completeMusic(address).finally(()=>musicDownloads.delete(address));
    musicDownloads.set(address,pending);
  }
  try{
    const response=(await pending).clone();
    if(!range)return response;
    const bytes=await response.arrayBuffer();
    const parsed=/^bytes=(\d*)-(\d*)$/.exec(range);
    const first=parsed?.[1]?Number(parsed[1]):Math.max(0,bytes.byteLength-Number(parsed?.[2]));
    const last=!parsed?.[1]||!parsed[2]?bytes.byteLength-1:Math.min(Number(parsed[2]),bytes.byteLength-1);
    if(!parsed||(!parsed[1]&&!parsed[2])||first>last)
      return new Response(null,{status:416,headers:{'Content-Range':`bytes */${bytes.byteLength}`}});
    return new Response(bytes.slice(first,last+1),{status:206,headers:{
      'Content-Type':'audio/mpeg','Accept-Ranges':'bytes','Content-Length':String(last-first+1),
      'Content-Range':`bytes ${first}-${last}/${bytes.byteLength}`
    }});
  }catch{return new Response(null,{status:503});}
}
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const requested=new URL(event.request.url);requested.hash='';
  // Installed games can be opened from a bookmarked/share URL with a query
  // string. Match only the exact known asset pathname within this SW scope,
  // then serve the byte-verified immutable release without network access.
  requested.search='';
  const address=requested.href===root?app:requested.href;
  if(music.has(address)){event.respondWith(musicResponse(address,event.request.headers.get('Range')));return;}
  if(!assets.has(address))return;
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    // Never mix old active assets with a new deployment.
    const cached=await cache.match(address);
    if(cached){
      if(checkedCache.has(address)||await responseMatches(cached,assets.get(address))){
        checkedCache.add(address);return cached;
      }
      // Cache Storage may contain an incomplete or damaged asset after a
      // crash. Never serve it or silently borrow bytes from an older patch.
      await cache.delete(address);
    }
    checkedCache.delete(address);
    // Browser cache eviction is recoverable only using the exact same release.
    try{
      const recovered=await verifiedResponse(address,assets.get(address));
      try{await cache.put(address,recovered.clone());checkedCache.add(address);}catch{/* Quota exceeded: the verified response can still be played. */}
      return recovered;
    }catch{return new Response('Offline app cache missing. Reopen while connected.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});}
  })());
});

// A waiting worker can only be promoted by a user request from a controlled
// game window. Each game window must freeze its lobby and acknowledge first.
let applying=false;
async function gameWindows(){
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  return windows.filter(client=>{
    const address=new URL(client.url);address.search='';address.hash='';
    return address.href===root||address.href===app;
  });
}
function checkWindow(client,token){
  return new Promise(resolve=>{
    const {port1,port2}=new MessageChannel();
    const finish=result=>{clearTimeout(timer);port1.close();resolve(result);};
    const timer=setTimeout(()=>finish('다른 게임 창의 상태를 확인할 수 없습니다.'),3000);
    port1.onmessage=event=>finish(event.data?.token===token?event.data.reason:'다른 게임 창의 상태를 확인할 수 없습니다.');
    try{client.postMessage({type:'card-duel-prepare-update',release:release.id,version:release.version,token},[port2]);}
    catch{finish('다른 게임 창의 상태를 확인할 수 없습니다.');}
  });
}
self.addEventListener('message',event=>{
  const port=event.ports[0],data=event.data;
  if(!port)return;
  if(data?.type==='card-duel-release'){
    port.postMessage({release:release.id,version:release.version});
    return;
  }
  if(data?.type!=='card-duel-apply-update'||data.release!==release.id||applying||
    self.registration.waiting?.state!=='installed')return;
  applying=true;
  event.waitUntil((async()=>{
    const token=crypto.randomUUID();
    let windows=[];
    try{
      windows=await gameWindows();
      if(!windows.some(client=>client.id===event.source?.id))throw Error('이 게임 창에서 다시 시도하세요.');
      const reasons=await Promise.all(windows.map(client=>checkWindow(client,token)));
      const reason=reasons.find(value=>value!==null);
      if(reason!==undefined)throw Error(typeof reason==='string'?reason:'게임 저장 상태를 확인할 수 없습니다.');
      const confirmed=await gameWindows();
      if(confirmed.some(client=>!windows.some(known=>known.id===client.id)))throw Error('새 게임 창이 열렸습니다. 잠시 후 다시 시도하세요.');
      // Locks prevent new actions in the verified windows up to controllerchange.
      port.postMessage({ok:true});
      await self.skipWaiting();
    }catch(error){
      for(const client of windows)client.postMessage({type:'card-duel-cancel-update',token});
      port.postMessage({reason:error.message});
    }finally{applying=false;}
  })());
});
