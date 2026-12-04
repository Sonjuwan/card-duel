/* The build substitutes a content-derived cache identifier and asset digests. */
const release = {"id":"bded5b31592a49a4df21f7cd758382494a8a5a08536bfdea0f7043c4569f033c","version":"0.393.0","files":{"game.js":"7cbdc2049620745602cb52dc3db186178cc9612bd9d2e7c80c638202ec2b01c8","game.css":"d9394e75a54968fcd7a26fcf65112c3fd09c5b6e262620783eb118058b930267","manifest.webmanifest":"33157d32a642993fafa17e4fe37ac0c3b753cbe11a0904415cb18dcab2fa6e0f","register.js":"5d520305eda39fc7693ff5517f0528b9cebc37647e1cdeb2de6e5444065cf80d","icon-192.png":"86c0051b33bdc477c1eec264ded9040dea066f26442e49277933d876acbe9d8c","icon-512.png":"a172217aecad11a3d1be37cb9129aad85408fccc0626bdfbcd1979aa15d92931","index.html":"bf15f6ead3d75ffb4732dd542a491e59baaee85eee49d4dd4fabd0f0ecffe21f"}};
const prefix = 'card-duel-solo-app:' + self.registration.scope + ':';
const cacheName = prefix + release.id;
const url = path => new URL(path, self.registration.scope).href;
const assets = new Map(Object.entries(release.files).map(([path,hash])=>[url(path),hash]));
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
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const requested=new URL(event.request.url);requested.hash='';
  // Installed games can be opened from a bookmarked/share URL with a query
  // string. Match only the exact known asset pathname within this SW scope,
  // then serve the byte-verified immutable release without network access.
  requested.search='';
  const address=requested.href===root?app:requested.href;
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
