const images=import.meta.glob<string>('./assets/original-journey/*.webp',{eager:true,import:'default',query:'?inline'});

export function regionalLandscape(regionId:string){
  return images[`./assets/original-journey/${regionId}.webp`];
}

const boards=import.meta.glob<string>('./assets/regional-boards/*.webp',{eager:true,import:'default',query:'?inline'});

export function regionalBoard(regionId:string){
  return boards[`./assets/regional-boards/${regionId}.webp`]??regionalLandscape(regionId);
}
