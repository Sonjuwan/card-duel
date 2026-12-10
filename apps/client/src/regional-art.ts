const images=import.meta.glob<string>('./assets/original-journey/*.webp',{eager:true,import:'default',query:'?inline'});

export function regionalLandscape(regionId:string){
  return images[`./assets/original-journey/${regionId}.webp`];
}

const decor=import.meta.glob<string>('./assets/original-journey-corners/*.webp',{eager:true,import:'default',query:'?inline'});

export function regionalCorners(regionId:string){
  return [1,2,3,4].map(corner=>decor[`./assets/original-journey-corners/${regionId}-${corner}.webp`]);
}
