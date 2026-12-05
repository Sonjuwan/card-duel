import type {Catalog,Deck,Action} from '../../../packages/engine/src/index.ts';
import type {DawnMode,DawnProgress,DawnSlot,DawnSpeed} from '../../../packages/campaign/progress.ts';
import type {QuestProgress} from '../../../packages/quest-types.ts';
import type {AnimationSpeed,RoomView} from '../../../packages/protocol.ts';
import type {SoloNamespace} from './solo-slots.ts';

export type DawnRequest={type:'load';catalog:Catalog;hash:string;slot:DawnSlot;trial?:boolean;namespace?:SoloNamespace}
  |{type:'journey';seed:number}|{type:'start';mode:DawnMode;stage?:number;deck:Deck;animationSpeed:AnimationSpeed;journeySeed?:number;projectionUnlocked?:boolean}
  |{type:'trial';stage:number;candidate:string;level:number;seed:number;deck:Deck;animationSpeed:AnimationSpeed}
  |{type:'resume'}  |{type:'retrySave';leaveAfter?:boolean}
|{type:'act';revision:number;action:Action}|{type:'plan';revision:number}|{type:'bot';revision:number}
  |{type:'pause'}|{type:'speed';speed:DawnSpeed}|{type:'visibility';visible:boolean;at:number};
export type DawnOverview=Omit<DawnProgress,'battle'>&{
  pending?:{id:string;mode:DawnMode;stage:number};
  quests?:QuestProgress;
  rival?:{name:string;heroClass:string;archetype:string;representative?:string;arenaName?:string};
};
export type DawnResponse={type:'update';overview:DawnOverview|null;room?:RoomView;battleCardHash?:string;battleDefinition?:{mode:DawnMode;stage:number;opponentName:string;arenaPoints?:{before:number;after:number}};rewards?:string[]}
  |{type:'planned';revision:number;wait:number}|{type:'error';message:string;saveRetryable?:true};
