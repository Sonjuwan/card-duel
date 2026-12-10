const images=import.meta.glob<string>('./assets/original-journey/*.webp',{eager:true,import:'default',query:'?inline'});

export function regionalLandscape(regionId:string){
  return images[`./assets/original-journey/${regionId}.webp`];
}
