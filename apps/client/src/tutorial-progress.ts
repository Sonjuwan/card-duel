import {currentSoloNamespace,dawnPlaytestStorageKey} from './solo-slots.ts';

export const TUTORIAL_KEY='runehall-tutorial-v1';
export async function isFirstTutorialLaunch(){
  try{
    const playtest=currentSoloNamespace()==='dawn-playtest';
    const existingKeys=playtest?dawnPlaytestStorageKey('slot-'):undefined;
    if(Object.keys(localStorage).some(key=>existingKeys?key.startsWith(existingKeys):/^(?:card-duel-|runehall-slot-reset:)/.test(key)))return false;
    if(typeof indexedDB.databases!=='function')return false;
    const databases=await indexedDB.databases();
    return !databases.some(db=>db.name?.startsWith(dawnPlaytestStorageKey('card-duel-solo-saves-')));
  }catch{return false;}
}
