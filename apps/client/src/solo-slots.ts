/** Fixed, non-destructive save slots. Slot 1 keeps every legacy key/address. */
export const SOLO_SLOTS=[1,2,3] as const;
export type SoloSlot=typeof SOLO_SLOTS[number];
export const validSoloSlot=(value:unknown):value is SoloSlot=>SOLO_SLOTS.includes(value as SoloSlot);
/** Coalesce focus/visibility events without letting hidden slot probes waste CPU. */
export function slotPreviewRefreshAction(visible:boolean,active:boolean):'start'|'cancel'|'skip'{
  if(!visible)return active?'cancel':'skip';
  return active?'skip':'start';
}
/** The public game and playtest share a GitHub Pages origin. Keep existing
 * save addresses stable and give the playtest its own storage keys. */
export type SoloNamespace='main'|'ui-preview'|'dawn-playtest'|'t052-validation';
export const currentSoloNamespace=(pathname=typeof window==='undefined'?'':window.location.pathname):SoloNamespace=>{
  if(/(?:^|\/)t052-validation(?:\/|$)/.test(pathname))return 't052-validation';
  if(/(?:^|\/)dawn-playtest(?:\/|$)/.test(pathname))return 'dawn-playtest';
  return /(?:^|\/)ui-preview(?:\/|$)/.test(pathname)?'ui-preview':'main';
};
const isolatedPrefix={main:'','ui-preview':'','dawn-playtest':'runehall-dawn-playtest:','t052-validation':'runehall-t052-validation:'} satisfies Record<SoloNamespace,string>;
export const dawnPlaytestStorageKey=(key:string,namespace=currentSoloNamespace())=>
  isolatedPrefix[namespace]+key;
export const usesIntegratedUi=(namespace:SoloNamespace,official:boolean)=>
  namespace==='dawn-playtest'||official&&(namespace==='ui-preview'||namespace==='t052-validation');
export const validSlotGeneration=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{32}$/.test(value);
export const soloSlotDatabase=(slot:SoloSlot,namespace:SoloNamespace='main',developerFree=false,generation='')=>{
  if(!validSoloSlot(slot))throw Error('잘못된 저장 슬롯');
  const original=slot===1?'card-duel-solo-saves-v1':`card-duel-solo-saves-v1-slot-${slot}`;
  const scoped=dawnPlaytestStorageKey(namespace==='ui-preview'?`${original}-ui-preview`:original,namespace);
  return scoped+(developerFree?'-developer-free':'')+(generation?'-generation-'+generation:'');
};
export type SlotStorage=Pick<Storage,'getItem'|'setItem'|'key'|'length'>;
const selectedKey='card-duel-active-solo-slot-v1';
const selectedSlotKey=(namespace:SoloNamespace)=>dawnPlaytestStorageKey(namespace==='ui-preview'?'card-duel-ui-preview-active-solo-slot-v1':selectedKey,namespace);
const browserStorage=():SlotStorage|undefined=>{try{return globalThis.localStorage;}catch{return undefined;}};
export const slotResetKey=(slot:SoloSlot,namespace:SoloNamespace)=>dawnPlaytestStorageKey(`runehall-slot-reset:${namespace}:${slot}`,namespace);
export function readSlotReset(slot:SoloSlot,namespace:SoloNamespace,storage=browserStorage()){
  const data=JSON.parse(storage?.getItem(slotResetKey(slot,namespace))??'null');
  if(data===null)return {generation:'',pending:[] as string[]};
  if(!validSlotGeneration(data.generation)||!Array.isArray(data.pending)||!data.pending.every((value:unknown)=>value===''||validSlotGeneration(value))||data.pending.includes(data.generation))
    throw Error('슬롯 초기화 기록이 손상되었습니다.');
  return {generation:data.generation as string,pending:data.pending as string[]};
}
export function slotPrefix(slot:SoloSlot,namespace:SoloNamespace,generation:string){
  if(generation)return dawnPlaytestStorageKey(`runehall-slot:${namespace}:${slot}:${generation}:`,namespace);
  if(isolatedPrefix[namespace])return dawnPlaytestStorageKey(`slot-${slot}:`,namespace);
  return namespace==='ui-preview'?`card-duel-ui-preview-slot-${slot}:`:slot===1?'':`card-duel-slot-${slot}:`;
}
export function readSelectedSlot(storage=browserStorage(),namespace:SoloNamespace=currentSoloNamespace()):SoloSlot{try{const value=Number(storage?.getItem(selectedSlotKey(namespace)));if(validSoloSlot(value))return value;}catch{}return 1;}
export function rememberSlot(slot:SoloSlot,storage=browserStorage(),namespace:SoloNamespace=currentSoloNamespace()){if(!validSoloSlot(slot))return false;try{if(!storage)return false;storage.setItem(selectedSlotKey(namespace),String(slot));return true;}catch{return false;}}
/** Captures its slot forever; switching another tab or changing preference cannot redirect writes. */
export function soloSlotStorage(slot:SoloSlot,storage=browserStorage(),namespace:SoloNamespace=currentSoloNamespace(),deckMode:'player'|'developer'='player'):SlotStorage{
  if(!validSoloSlot(slot))throw Error('잘못된 저장 슬롯');
  const generation=readSlotReset(slot,namespace,storage).generation;
  const prefix=slotPrefix(slot,namespace,generation)+(deckMode==='developer'?'developer:':'');
  const keys=()=>{
    if(!storage)return [];
    return Array.from({length:storage.length},(_,i)=>storage.key(i)).filter((key):key is string=>typeof key==='string'&&(
      deckMode==='developer'?key.startsWith(prefix):
      generation||namespace!=='main'?key.startsWith(prefix)&&!key.startsWith(prefix+'developer:'):
      slot===1?!key.startsWith('card-duel-slot-')&&!key.startsWith('card-duel-ui-preview-')&&!key.startsWith('developer:')&&!key.startsWith(isolatedPrefix['dawn-playtest'])&&!key.startsWith(isolatedPrefix['t052-validation']):
      key.startsWith(prefix)&&!key.startsWith(prefix+'developer:')
    )).map(key=>key.slice(prefix.length));
  };
  return {getItem:key=>storage?.getItem(prefix+key)??null,setItem:(key,value)=>{if(!storage||readSlotReset(slot,namespace,storage).generation!==generation)throw Error('저장 슬롯이 닫혔습니다.');storage.setItem(prefix+key,value);},get length(){return keys().length;},key:index=>keys()[index]??null};
}
export function hasSlotLocalData(slot:SoloSlot,storage=browserStorage(),namespace:SoloNamespace=currentSoloNamespace()):boolean{
  // An unavailable storage is not evidence of a fresh slot.
  if(!storage)return true;
  try{const scoped=soloSlotStorage(slot,storage,namespace);return Array.from({length:scoped.length},(_,i)=>scoped.key(i)).some(key=>!!key&&key.startsWith('card-duel-')&&key!==selectedKey);}catch{return true;}
}
