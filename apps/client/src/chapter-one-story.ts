import story from '../../../data/prairie/story/chapter-one.json' with {type:'json'};

export const chapterOneOpening=story.opening;
export function chapterOneStage(stage:number){
  return story.stages[String(stage) as keyof typeof story.stages];
}
const opponents:Readonly<Record<string,{name:string;lines:Readonly<Record<string,string>>}>>=story.opponents;
export function chapterOpponentLine(variant:string,turn:number){
  const opponent=opponents[variant.replace(/_(aggro|midrange|control|big)$/u,'')];
  const text=opponent?.lines[String(turn)];
  return opponent&&text?{speaker:opponent.name,text}:undefined;
}
