import soundtrack from '../../../data/prairie/music/soundtrack.json' with {type:'json'};

export const musicAssets=Object.values(soundtrack).map(track=>track.file);
export function splitSoloMusic(script,read){return {script,files:Object.fromEntries(musicAssets.map(name=>[name,read(name)]))};}
export function restoreSoloMusic(script,_read,_available=musicAssets){return script;}
