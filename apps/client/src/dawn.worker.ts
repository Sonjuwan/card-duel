import {dawnPlaytestStorageKey} from './solo-slots.ts';
import {arenaOpponent,adventureOpponent} from '../../../packages/campaign/opponents.ts';
import {dawnCrossroads,dawnStages} from '../../../packages/campaign/design.ts';
import {dawnOwnedCards,isDawnArena} from '../../../packages/campaign/progress.ts';
import {dawnOpponentDeck} from '../../../packages/campaign/decks.ts';
import {isBotDifficulty} from '../../../packages/engine/src/index.ts';
import type {DawnBattle,DawnSlot} from '../../../packages/campaign/progress.ts';
import type {Action,BotDecision,Catalog} from '../../../packages/engine/src/index.ts';
import type {DawnRequest,DawnResponse,DawnOverview} from './dawn-protocol.ts';
import {DAWN_DATABASE_NAME,DawnSaveStore} from './dawn-save.ts';
import type {DawnJourneyRecord} from './dawn-save.ts';
import {dawnThinkingMs,newDawnDuel,newDawnTrial,restoreDawnDuel} from './dawn-duel.ts';
import type {LocalDuel} from './local-duel.ts';

let store:DawnSaveStore;
let slot:DawnSlot=1,hash='',catalog:Catalog;
let record:DawnJourneyRecord|null=null,duel:LocalDuel|undefined;
let battleDefinition:DawnBattle|undefined;
let trial=false;
let arenaPoints:{before:number;after:number}|undefined;
let planned:{revision:number;actions:Action[];startedAt:number;readyAt:number}|undefined;
let retryTurn:{previous:number;expired:boolean;candidate:LocalDuel}|undefined;
let hiddenAt:number|undefined;
let queue=Promise.resolve();
let expiryTimer:ReturnType<typeof setTimeout>|undefined;

const send=(message:DawnResponse)=>globalThis.postMessage(message);
const enqueue=(act:()=>Promise<void>)=>{
  queue=queue.then(act).catch(error=>send({type:'error',message:error instanceof Error?error.message:'모험 경기 요청을 처리할 수 없습니다.'}));
};
function scheduleExpiry(){
  clearTimeout(expiryTimer);
  const active=duel,deadline=active?.turnDeadline();
  if(!active||deadline===undefined||retryTurn)return;
  expiryTimer=setTimeout(()=>enqueue(async()=>{
    if(duel!==active||active.turnDeadline()!==deadline)return;
    const revision=active.view().state?.revision;
    if(revision!==undefined&&active.expireTurn())await saveTurn(revision,true);
  }),Math.max(1,deadline-Date.now()+1));
}
function overview():DawnOverview|null{
  if(!record)return null;
  const {checkpoint:_,matchQuestSerial:__,battle,...progress}=record;
  const stage=dawnStages[progress.stage-1];
  const arena=arenaOpponent(progress.seed,progress.arenaAttempts);
  const pirate=!!catalog.pirate_trial_boarding_crew;
  const arenaName=`${pirate&&arena.heroClass==='rogue'?'해적':dawnCrossroads.classes[arena.classIndex]} · ${arena.archetype}`;
  const result:DawnOverview={...progress};
  if(battle)result.pending={id:battle.id,mode:battle.mode,stage:battle.stage};
  if(progress.regularWins<36){
    const ai=adventureOpponent(progress.seed,progress.stage,progress.regularWins,progress.regularAttempts);
    const id=`adv_s${String(stage.id).padStart(2,'0')}_${ai.slot}`;
    const chosen=dawnOpponentDeck({id:'preview',mode:'adventure',stage:stage.id,deckId:id,playerUnlockIndex:0,aiLevel:1,seed:0,opponentRevision:pirate&&ai.heroClass==='rogue'?3:2},catalog);
    result.rival={name:`${stage.encounter_titles[ai.classIndex].name} · ${dawnCrossroads.rules.npc_archetype_suffix[ai.archetype as keyof typeof dawnCrossroads.rules.npc_archetype_suffix]}`,
      heroClass:chosen.deck.heroClass,archetype:ai.archetype,representative:chosen.exclusiveIds[0],arenaName};
  }else result.rival={name:stage.boss.name,heroClass:'',archetype:stage.boss.archetype,arenaName};
  return result;
}
function update(rewards?:string[]){
  scheduleExpiry();
  const ticket=battleDefinition;
  const stage=ticket&&dawnStages[ticket.stage-1];
  const pair=ticket?.deckId.match(/c([1-9])_a([1-4])_v[1-5]$/);
  const heroIndex=Number(pair?.[1])-1,typeIndex=Number(pair?.[2])-1;
  const style=dawnCrossroads.archetypes[typeIndex] as keyof typeof dawnCrossroads.rules.npc_archetype_suffix;
  const opponentName=ticket?.mode==='boss'?stage!.boss.name:
    pair&&ticket&&(isDawnArena(ticket.mode)?`${ticket.opponentRevision===3?'해적':dawnCrossroads.classes[heroIndex]} · ${style}`:
      `${stage!.encounter_titles[heroIndex].name} · ${dawnCrossroads.rules.npc_archetype_suffix[style]}`)||'AI';
  send({type:'update',overview:overview(),room:duel?.view(),battleCardHash:duel?record?.checkpoint?.catalogHash:undefined,battleDefinition:battleDefinition?{mode:battleDefinition.mode,stage:battleDefinition.stage,opponentName,arenaPoints}:undefined,...(rewards?.length?{rewards}:{})});
}
async function saveTurn(previous:number,expired=false):Promise<boolean>{
  if(trial){planned=undefined;update();return true;}
  const checkpoint=duel?.checkpoint();
  if(!checkpoint)throw new Error('모험 경기 상태를 저장할 수 없습니다.');
  const before=new Set(dawnOwnedCards(record!));
  const rankBefore=record!.rankPoints;
  try{
    record=await store.saveTurn(slot,previous,checkpoint,expired);
  }catch(error){
    const failed=duel;
    try{record=await store.read(slot);}catch{/* Keep the last confirmed checkpoint if storage still fails. */}
    const saved=record?.checkpoint;
    retryTurn=failed&&saved?.summary.code===checkpoint.summary.code&&saved.state.revision===previous
      ?{previous,expired,candidate:failed}:undefined;
    duel=record&&saved?restoreDawnDuel(record,catalog,saved,hash):undefined;
    update();
    if(!retryTurn)throw error;
    send({type:'error',message:error instanceof Error?error.message:'경기를 저장할 수 없습니다.',saveRetryable:true});
    return false;
  }
  retryTurn=undefined;
  if(checkpoint.state.phase==='finished'&&battleDefinition?.mode==='arena')
    arenaPoints={before:rankBefore,after:record.rankPoints};
  planned=undefined;
  update(dawnOwnedCards(record).filter(id=>!before.has(id)));
  return true;
}
async function handle(message:DawnRequest){
  if(message.type==='visibility'){
    if(!message.visible){hiddenAt??=message.at;return;}
    if(hiddenAt!==undefined&&planned)planned.readyAt+=Math.max(0,message.at-Math.max(hiddenAt,planned.startedAt));
    hiddenAt=undefined;return;
  }
  if(message.type==='load'){
    slot=message.slot;hash=message.hash;catalog=message.catalog;trial=message.trial===true;
    store=new DawnSaveStore(dawnPlaytestStorageKey(DAWN_DATABASE_NAME,message.namespace??'main'));
    record=trial?null:await store.read(slot);update();return;
  }
  if(!catalog)throw new Error('모험을 불러오는 중입니다.');
  if(trial&&['journey','speed','start','resume'].includes(message.type))throw new Error('시험 모드에서는 여정 진행을 변경할 수 없습니다.');
  switch(message.type){
    case 'journey':record=await store.startJourney(slot,message.seed);update();return;
    case 'speed':record=await store.setSpeed(slot,message.speed);planned=undefined;update();return;
    case 'start':{
      let started:LocalDuel|undefined;
      record=await store.openMatch(slot,message.mode,catalog,state=>{
        started=newDawnDuel(state,catalog,message.deck,hash,message.animationSpeed);
        const checkpoint=started.checkpoint();
        if(!checkpoint)throw new Error('모험 경기 상태를 저장할 수 없습니다.');
        return checkpoint;
      },message.stage,message.journeySeed);
      duel=started;battleDefinition=record.battle;arenaPoints=undefined;planned=undefined;update();return;
    }
    case 'trial':{
      const stage=dawnStages[message.stage-1];
      if(!trial||!stage||!isBotDifficulty(message.level)||!(message.candidate==='boss'||/^c[1-9]_a[1-4]_v[1-5]$/.test(message.candidate)))throw new Error('잘못된 모험 시험 설정입니다.');
      const boss=message.candidate==='boss',unlock=boss?stage.end_owned_count:stage.start_owned_count;
      const ticket:DawnBattle={id:`dawn-test:${message.seed}`,mode:boss?'boss':'adventure',stage:stage.id,seed:message.seed,aiLevel:message.level,
        deckId:boss?stage.boss.deck_id:`adv_s${String(stage.id).padStart(2,'0')}_${message.candidate}`,playerUnlockIndex:unlock-dawnCrossroads.initial_cards.length,
        opponentRevision:2};
      duel=newDawnTrial(ticket,catalog,message.deck,message.animationSpeed);battleDefinition=ticket;planned=undefined;update();return;
    }
    case 'resume':
      record=await store.read(slot);
      if(!record?.checkpoint)throw new Error('저장된 경기가 없습니다.');
      duel=restoreDawnDuel(record,catalog,record.checkpoint,hash);battleDefinition=record.battle;planned=undefined;update();return;
    case 'retrySave':{
      if(!retryTurn)return;
      const {previous,expired,candidate}=retryTurn;
      duel=candidate;
      if(await saveTurn(previous,expired)&&message.leaveAfter)await handle({type:'pause'});
      return;
    }
    case 'pause':retryTurn=undefined;duel=undefined;battleDefinition=undefined;arenaPoints=undefined;planned=undefined;update();return;
  }
  if(retryTurn&&!(message.type==='act'&&message.action.type==='concede'))return;
  const room=duel?.view();
  if(!duel||!room?.state||room.state.revision!==message.revision)throw new Error('이전 경기 화면입니다.');
  const revision=room.state.revision;
  switch(message.type){
    case 'act':
      if(duel.expireTurn())await saveTurn(revision,true);
      else{duel.act(revision,message.action);await saveTurn(revision);}
      return;
    case 'plan':{
      if(hiddenAt!==undefined||!duel.botReady())return;
      if(planned?.revision!==revision){
        const start=performance.now();
        const situation=duel.campaignBotSituation();
        const decision:BotDecision={legalActions:0,lethal:false};
        const actions=duel.planBotActions(decision);
        const target=dawnThinkingMs(situation,decision,actions[0]?.type==='endTurn',trial?'fast':record!.speed,battleDefinition!.seed,revision);
        const animation=duel.lastPresentationMs();
        planned={revision,actions,startedAt:performance.timeOrigin+start,readyAt:start+Math.max(target,animation)};
      }
      send({type:'planned',revision,wait:Math.max(0,planned.readyAt-performance.now())});
      return;
    }
    case 'bot':
      if(hiddenAt!==undefined||!planned||!duel.botReady()||planned.revision!==revision)return;
      if(performance.now()+2<planned.readyAt){send({type:'planned',revision,wait:planned.readyAt-performance.now()});return;}
      if(duel.botStep(planned.actions))await saveTurn(revision,true);
      return;
  }
}
globalThis.addEventListener('message',(event:MessageEvent<DawnRequest>)=>{
  enqueue(()=>handle(event.data));
});
