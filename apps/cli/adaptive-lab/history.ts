import { createHash, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync, renameSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { validateDeck } from '../../../packages/engine/src/index.ts';
import { loadBundledCards, loadCards } from './cards.ts';
import type { CardInput } from './cards.ts';
import { casesPerGeneration, matchupAt, protocol, settingsFrom } from './research.ts';
import type { Ledger } from './research.ts';
import type { GameResult } from './game.ts';

export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const hashPattern = /^[a-f0-9]{64}$/;
const filePattern = /^(?:[a-f0-9]{64}(?:\.t032-v\d+)?(?:\.cards)?|selected(?:\.t032-v\d+)?)\.json$/;
const ledgerPattern = /^([a-f0-9]{64})(?:\.t032-v\d+)?\.json$/;
const maxBytes = 64 * 1024 * 1024;
type FileEntry = {name:string; sha256:string; text:string};
export type Snapshot = {schema:1; origin:string; files:FileEntry[]; summary:unknown};
export const gameOutcome = (row:GameResult) => JSON.stringify([row.score,row.moves,row.turns,row.truncated]);
const count = (n:unknown) => Number.isSafeInteger(n) && Number(n) >= 0;

export function durableFile(path:string, text:string) {
  const temp = path + '.' + randomUUID() + '.tmp';
  writeFileSync(temp,text,{flag:'wx',flush:true});
  renameSync(temp,path);
}

export function makeSnapshot(origin:string, files:{name:string;text:string}[], summary:unknown = null):Snapshot {
  return {schema:1,origin,files:files.sort((a,b)=>a.name.localeCompare(b.name))
    .map(file=>({...file,sha256:digest(file.text)})),summary};
}

export function readSnapshot(text:string):Snapshot {
  if (Buffer.byteLength(text) > maxBytes) throw Error('백업이 지원 용량 64 MiB를 넘습니다.');
  const value:Snapshot=JSON.parse(text);
  if (value?.schema !== 1 || !/^[a-f0-9-]{36}$/.test(value.origin) || !Array.isArray(value.files) || !value.files.length) {
    throw Error('지원하지 않는 백업 형식입니다.');
  }
  const names=new Set<string>();
  for (const file of value.files) {
    if (!filePattern.test(file?.name) || names.has(file.name) || typeof file.text !== 'string' || digest(file.text) !== file.sha256) {
      throw Error('백업 파일 이름 또는 무결성 검사가 실패했습니다.');
    }
    JSON.parse(file.text);
    names.add(file.name);
  }
  return value;
}

export function folderSnapshot(source:string, destination:string):Snapshot {
  const absolute=realpathSync(source);
  if (absolute === realpathSync(destination)) throw Error('현재 연구 폴더와 다른 원본 폴더를 선택하세요.');
  const files:{name:string;text:string}[]=[];
  let bytes=0;
  for (const name of readdirSync(absolute)) {
    if (!filePattern.test(name)) continue;
    const path=join(absolute,name);
    const info=lstatSync(path);
    if (!info.isFile()) continue;
    bytes+=info.size;
    if (bytes > maxBytes / 2) throw Error('한 번에 가져올 수 있는 원본 JSON은 32 MiB까지입니다.');
    const text=readFileSync(path,'utf8');
    JSON.parse(text);
    files.push({name,text});
  }
  if (!files.some(file=>ledgerPattern.test(file.name))) throw Error('선택한 폴더에 T032 경기 원장이 없습니다.');
  const bundled=loadBundledCards();
  const bundledFile=bundledEntry(bundled);
  if (files.some(file=>file.name===bundled.hash+'.t032-v2.json') && !files.some(file=>file.name===bundledFile.name)) files.push(bundledFile);
  const identity=files.filter(file=>ledgerPattern.test(file.name)).map(file=>file.name).sort().join('\n');
  const owner=existsSync(join(absolute,'machine-id')) ? readFileSync(join(absolute,'machine-id'),'utf8').trim() : '';
  const stable=/^[a-f0-9-]{36}$/.test(owner) ? owner : digest(absolute+'\0'+identity).slice(0,36);
  return makeSnapshot(stable,files);
}

export function bundledEntry(cards:CardInput) {
  return {name:cards.hash+'.t032-v2.cards.json',text:JSON.stringify({version:cards.version,cards:Object.values(cards.catalog)})};
}

export function gameResult(value:GameResult) {
  return value && [0,.5,1].includes(value.score) && count(value.moves) && count(value.turns) &&
    typeof value.truncated === 'boolean' && count(value.cpuMicros);
}

function checkpoint(file:FileEntry, cards:CardInput):Ledger {
  const value:Ledger=JSON.parse(file.text);
  if (file.name!==cards.hash+'.t032-v2.json' || value.protocol!==protocol || !count(value.generation)
      || value.generation<1 || !count(value.cursor) || value.cursor>=casesPerGeneration ||
      !count(value.played) || !count(value.reused) || !count(value.cpuMicros) ||
      !value.cache || !value.cells || !Array.isArray(value.results)) throw Error('체크포인트 헤더 불일치');
  settingsFrom(value.settings);
  if(value.sessions && (!Array.isArray(value.sessions) || value.sessions.some(row=>
    !row || !/^[a-f0-9-]{36}$/.test(row.id) || !/^[a-f0-9-]{36}$/.test(row.origin) ||
    !count(row.playedBefore)||!count(row.playedAfter)||!count(row.reusedBefore)||!count(row.reusedAfter) ||
    !Number.isFinite(Date.parse(row.startedAt))||!Number.isFinite(Date.parse(row.savedAt))))) throw Error('세션 기록 불일치');
  const games=Object.entries(value.cache);
  if (games.length!==value.played || games.some(([key,row])=>!hashPattern.test(key)||!gameResult(row))) throw Error('경기 원장 불일치');
  for (const [key,row] of Object.entries(value.inheritedGames ?? {})) {
    if (!hashPattern.test(key) || !gameResult(row)) throw Error('승계 경기 원장 불일치');
  }
  const found=(keys:string[])=>Array.isArray(keys)&&keys.length===4&&keys.every(key=>Object.hasOwn(value.cache,key) || Object.hasOwn(value.inheritedGames ?? {},key));
  const candidate=(row:{strength:number;deck:Parameters<typeof validateDeck>[0]})=>{
    if (!row || !Number.isFinite(row.strength)) throw Error('모델 불일치');
    validateDeck(row.deck,cards.catalog);
  };
  for (const row of Object.values(value.cells)) {
    if (!Array.isArray(row.models)||!row.models.length||!row.models.every(Number.isFinite)) throw Error('모델 목록 불일치');
    validateDeck(row.deck,cards.catalog);
  }
  for (const row of value.results) {
    candidate(row.baseline);candidate(row.winner);
    if (![...row.developmentGroups,...row.independentEvidence].every(group=>found(group.games))) throw Error('결과의 원장 참조 불일치');
  }
  if (value.active) {
    const active=value.active;
    const fixture=matchupAt(value.generation,value.cursor);
    const key=[fixture.ownHero,fixture.own,fixture.opponentHero,fixture.opponent].join(':');
    if (Object.keys(fixture).some(key=>fixture[key as keyof typeof fixture]!==active[key as keyof typeof fixture]) ||
        !Object.hasOwn(value.cells,key) || active.arm!==(value.cursor % 2 ? 'deck':'ai') ||
        ![0,1,2,3].includes(active.stage)||!active.entries.length) throw Error('진행 위치 불일치');
    candidate(active.baseline);
    for (const entry of active.entries) {
      candidate(entry.candidate);
      if (!entry.groups.every(group=>found(group.games))) throw Error('후보 원장 참조 불일치');
    }
    if (!active.review.every(group=>found(group.games))) throw Error('독립 원장 참조 불일치');
  }
  return value;
}

export class History {
  readonly archive:string;
  readonly origin:string;
  private readonly seen=new Set<string>();
  private readonly historical=new Map<string,Set<string>>();
  private readonly conflicts=new Set<string>();
  private readonly outcomes=new Map<string,string>();
  private readonly reusable=new Map<string,GameResult>();
  private readonly counts=new Map<string,number>();
  private readonly bundled=loadBundledCards();
  readonly entries:{id:string;origin:string;summary:unknown;files:{name:string;played:number|null;compatible:boolean}[]}[]=[];

  constructor(readonlyDirectory:string) {
    this.directory=resolve(readonlyDirectory);
    this.archive=join(this.directory,'history');
    mkdirSync(this.archive,{recursive:true});
    const idPath=join(this.directory,'machine-id');
    if (!existsSync(idPath)) durableFile(idPath,randomUUID());
    this.origin=readFileSync(idPath,'utf8').trim();
    if (!/^[a-f0-9-]{36}$/.test(this.origin)) throw Error('연구 PC 식별자가 손상됐습니다.');
    for (const name of readdirSync(this.archive)) {
      if (!/^[a-f0-9]{64}\.json$/.test(name)) continue;
      const raw=readFileSync(join(this.archive,name),'utf8');
      if (name!==digest(raw)+'.json') throw Error('로컬 이력 백업의 무결성 검사가 실패했습니다.');
      this.index(readSnapshot(raw),digest(raw));
    }
  }
  readonly directory:string;

  private inspect(snapshot:Snapshot) {
    const bundled=this.bundled;
    const loaded=new Map([[bundled.hash,bundled]]);
    const preference=snapshot.files.find(file=>file.name==='selected.t032-v2.json');
    const selected=preference?JSON.parse(preference.text):null;
    for (const file of snapshot.files) {
      if (!file.name.endsWith('.t032-v2.cards.json')) continue;
      try {
        const cards=loadCards(file.text,selected?.hash===file.name.slice(0,64) && typeof selected?.filename==='string' ? selected.filename : file.name);
        if (file.name===cards.hash+'.t032-v2.cards.json') loaded.set(cards.hash,cards);
      } catch { /* A previous card environment remains in archive. */ }
    }
    return snapshot.files.flatMap(file=>{
      const match=ledgerPattern.exec(file.name);
      if (!match) return [];
      const cardHash=match[1];
      const data=JSON.parse(file.text);
      const cards=loaded.get(cardHash);
      let usable:Ledger|undefined;
      if (cards) {
        try { usable=checkpoint(file,cards); } catch { /* Archive incompatible checkpoint. */ }
      }
      return [{file,cardHash,cards,data,usable}];
    });
  }

  private index(snapshot:Snapshot,id:string) {
    if (this.seen.has(id)) return;
    const files=this.inspect(snapshot).map(({file,cardHash,data,usable})=>{
      const keys=this.historical.get(cardHash) ?? new Set<string>();
      if (data?.cache && typeof data.cache === 'object' && typeof data.protocol === 'string') {
        for (const [key,row] of Object.entries(data.cache as Record<string,GameResult>)) {
          if (!hashPattern.test(key) || !gameResult(row)) continue;
          const identity=data.protocol+':'+key;
          keys.add(identity);
          const outcome=gameOutcome(row);
          if (this.outcomes.has(identity) && this.outcomes.get(identity)!==outcome) this.conflicts.add(identity);
          this.outcomes.set(identity,outcome);
          if (usable && !row.truncated) this.reusable.set(key,row);
        }
      }
      this.historical.set(cardHash,keys);
      this.counts.set(cardHash,keys.size);
      return {name:file.name,played:count(data?.played) ? data.played as number : null,compatible:!!usable};
    });
    this.entries.push({id,origin:snapshot.origin,summary:snapshot.summary,files});
    this.seen.add(id);
  }

  getGame(key:string) {
    return this.conflicts.has(protocol+':'+key) ? undefined : this.reusable.get(key);
  }
  totals(hash:string, restored:number, native:Record<string,GameResult>) {
    const keys=this.historical.get(hash);
    let overlap=0;
    if (keys) for (const key of Object.keys(native)) if (keys.has(protocol+':'+key)) overlap++;
    return {previous:Math.max(restored,(this.counts.get(hash) ?? 0)-overlap+restored),
      archives:this.entries.length,conflicts:this.conflicts.size};
  }

  import(raw:string, allowResume=true, selectedHash?:string) {
    const snapshot=readSnapshot(raw);
    const id=digest(raw);
    if (!this.seen.has(id)) {
      const inspected=this.inspect(snapshot);
      if (!inspected.length) throw Error('백업에 연구 체크포인트가 없습니다.');
      durableFile(join(this.archive,id+'.json'),raw);
      this.index(snapshot,id);
    }
    const resumed:string[]=[];
    const held:string[]=[];
    if (allowResume) for (const {file,cards,usable} of this.inspect(snapshot)) {
      if (!cards || !usable || (selectedHash && cards.hash!==selectedHash)) continue;
      const destination=join(this.directory,file.name);
      const cardFile=join(this.directory,cards.hash+'.t032-v2.cards.json');
      const sourceCard=snapshot.files.find(entry=>entry.name===basename(cardFile)) ?? bundledEntry(cards);
      if (existsSync(destination)) {
        if (readFileSync(destination,'utf8')!==file.text) held.push(cards.hash);
        continue;
      }
      if (!existsSync(cardFile)) {
        const data=JSON.parse(sourceCard.text);
        durableFile(cardFile,Array.isArray(data)?JSON.stringify({version:cards.version,cards:data}):sourceCard.text);
      }
      durableFile(destination,file.text);
      resumed.push(cards.hash);
    }
    return {id,resumed,held};
  }

  resume(id:string) {
    if (!hashPattern.test(id)) throw Error('올바른 백업 ID를 입력하세요.');
    const raw=readFileSync(join(this.archive,id+'.json'),'utf8');
    if (digest(raw)!==id) throw Error('백업 무결성을 확인하지 못했습니다.');
    return this.import(raw);
  }

  archiveFile(id:string) {
    if (!hashPattern.test(id)) throw Error('올바른 백업 ID를 입력하세요.');
    const raw=readFileSync(join(this.archive,id+'.json'),'utf8');
    if (digest(raw)!==id) throw Error('백업 무결성을 확인하지 못했습니다.');
    return raw;
  }

  restore(raws:string[], selection?:string):{resumed:string[];held:string[];multiple?:true} {
    for(const raw of raws) this.import(raw,false);
    const compatible=raws.map(raw=>({raw,snapshot:readSnapshot(raw)}))
      .flatMap(({raw,snapshot})=>this.inspect(snapshot).flatMap(row=>row.usable?
        [{raw,origin:snapshot.origin,hash:row.cardHash,ledger:row.usable}]:[]));
    if(selection) {
      const chosen=compatible.find(item=>digest(item.raw)===selection);
      if(!chosen) throw Error('선택한 백업 ID에 호환 체크포인트가 없습니다.');
      return this.import(chosen.raw);
    }
    const resumed:string[]=[];
    const held:string[]=[];
    let multiple=false;
    for(const hash of new Set(compatible.map(item=>item.hash))) {
      const items=compatible.filter(item=>item.hash===hash).sort((a,b)=>
        b.ledger.played-a.ledger.played || (Date.parse(b.ledger.savedAt ?? '')||0)-(Date.parse(a.ledger.savedAt ?? '')||0));
      const newest=items[0];
      const diverged=items.some(item=>item.origin!==newest.origin ||
        Object.entries(item.ledger.cache).some(([key,row])=>!newest.ledger.cache[key] ||
          gameOutcome(row)!==gameOutcome(newest.ledger.cache[key])));
      if(diverged) {multiple=true;continue;}
      const result=this.import(newest.raw,true,hash);
      resumed.push(...result.resumed);
      held.push(...result.held);
    }
    return {resumed,held,...(multiple?{multiple:true as const}:{})};
  }

  snapshot(cards:CardInput,path:string) {
    const saved=readFileSync(path,'utf8');
    const ledger:Ledger=JSON.parse(saved);
    const filename=cards.hash+'.t032-v2.cards.json';
    const file=join(this.directory,filename);
    const cardEntry=existsSync(file)?{name:filename,text:readFileSync(file,'utf8')}:bundledEntry(cards);
    return makeSnapshot(this.origin,[cardEntry,{name:basename(path),text:saved},
      {name:'selected.t032-v2.json',text:JSON.stringify({hash:cards.hash,filename:cards.filename})}],{
      researchId:digest(this.origin+':'+protocol+':'+cards.hash), cardVersion:cards.version,cardHash:cards.hash,
      programVersion:'t032-research-sync-1',engine:protocol, savedAt:ledger.savedAt,played:ledger.played,reused:ledger.reused,
      cpuMicros:ledger.cpuMicros, generation:ledger.generation,cursor:ledger.cursor,
      independent:ledger.active?.review.length ?? 0,session:ledger.sessions?.at(-1) ?? null,
      results:['ai','deck'].map(arm=>ledger.results.findLast(row=>row.arm===arm)).filter(Boolean),
    });
  }
}
