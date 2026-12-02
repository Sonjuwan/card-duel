import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CardStore} from '../../server/card-store.ts';
import {applyAction,createGame,getPlayerView,practiceDeck} from '../../../packages/engine/src/index.ts';
import type {Action,GameState,PlayerId} from '../../../packages/engine/src/index.ts';
import type {BattleAnimation,RoomView} from '../../../packages/protocol.ts';
import {recordBattlePresentation} from '../../../packages/battle-presentation.ts';
import {describeAcceptedAction} from '../../../packages/battle-animation.ts';
import {makePresentationPlan} from '../src/battle-presentation-plan.ts';
import {PlaybackTimeline} from '../src/battle-playback.ts';

const {catalog}=new CardStore().read();
const attack:Action={type:'attack',attackerId:'attacker',target:{kind:'hero',player:1}};
const view=(state:GameState,seat:PlayerId,animation?:BattleAnimation):RoomView=>({
  code:'BATTLE',seat,mode:'human',opponentConnected:true,status:'playing',state:getPlayerView(state,seat),animation,
});
function fixture(secret?:string){
  const state=createGame(catalog,[practiceDeck(catalog,'mage'),practiceDeck(catalog,'paladin')],{seed:7,firstPlayer:0});
  state.phase='playing';state.turn=3;
  state.players[0].board=[{cardId:'wolf',instanceId:'attacker',attack:3,health:3,maxHealth:3,attacksRemaining:1}];
  if(secret)state.players[1].secrets=[{cardId:secret,instanceId:'PRIVATE_TRIGGER_KEY'},{cardId:'ice_block',instanceId:'PRIVATE_OTHER_KEY'}];
  state.players[1].hand=[{cardId:'sheep_hex',instanceId:'PRIVATE_HAND_KEY'}];
  return state;
}
function run(state:GameState,action=attack){
  const capture=recordBattlePresentation(state,'BATTLE');
  const next=applyAction(state,0,action,{visualFrame:capture.visualFrame,visualEvent:capture.visualEvent});
  const {events,presentation}=capture.finish(next);
  assert.deepEqual(next,applyAction(state,0,action),'presentation preserves authoritative result, IDs and RNG');
  const animation=describeAcceptedAction(state,next,0,action,events,presentation)!;
  assert.equal(presentation.complete,true);
  return {animation,next,plan:(seat:PlayerId)=>{
    const result=makePresentationPlan(view(state,seat),view(next,seat,animation),animation,0);
    assert.ok(result);
    return result;
  }};
}

test('ordinary contact follows the full windup and lunge and stays readable',()=>{
  const state=fixture(),play=run(state),plan=play.plan(0);
  assert.deepEqual(plan.frames.filter(f=>f.motion).map(f=>[f.at,f.motion?.kind,f.motion?.duration]),[
    [0,'prepare',900],[900,'lunge',160],[1060,'contact',30],[2160,'return',150],
  ]);
  assert.equal(plan.duration,2310);
  const impact=plan.frames.find(f=>f.fx?.animation.kind==='attack');
  assert.equal(impact?.fx?.duration,1100);
  assert.equal(impact?.at,1060);
});

test('freeze trap reveals only the triggered secret, shows the bounce and cancels without contact for either seat',()=>{
  const state=fixture('freeze_trap'),play=run(state),payload=JSON.stringify(play.animation);
  assert.doesNotMatch(payload,/PRIVATE_|sheep_hex|ice_block/);
  assert.match(payload,/freeze_trap/);
  for(const seat of [0,1] as const){
    const plan=play.plan(seat);
    assert.deepEqual(plan.frames.flatMap(f=>f.secret?[f.secret.kind]:[]),['icon','card','effect']);
    assert.deepEqual(plan.frames.flatMap(f=>f.motion?[f.motion.kind]:[]),['prepare','cancel']);
    assert.equal(plan.frames.some(f=>f.fx?.animation.events?.some(e=>e.kind==='damage'||e.kind==='death')),false);
    const oldBoard=seat===0?plan.frames.at(-1)!.room?.state?.self.board:plan.frames.at(-1)!.room?.state?.opponent.board;
    if(oldBoard)assert.equal(oldBoard.length,0);
  }
  assert.equal(play.next.players[0].board.length,0);
  assert.ok(play.next.players[0].hand.some(c=>c.instanceId==='attacker'));
});

test('noble sacrifice exposes the temporary defender and redirects the resumed attack on both views',()=>{
  const state=fixture('noble_sacrifice'),play=run(state);
  for(const seat of [0,1] as const){
    const plan=play.plan(seat),lunge=plan.frames.find(f=>f.motion?.kind==='lunge');
    assert.ok(lunge);
    assert.equal(lunge.motion?.target?.kind,'minion');
    assert.ok(lunge.at>plan.frames.find(f=>f.secret?.kind==='effect')!.at);
    const defender=plan.frames.find(f=>(seat===0?f.room?.state?.opponent.board:f.room?.state?.self.board)?.some(card=>card.cardId==='defender_token'));
    assert.ok(defender&&defender.at<lunge.at,'the defender must appear before the attack redirects');
    const contact=plan.frames.find(f=>f.fx?.animation.kind==='attack');
    assert.ok(contact?.fx?.animation.events?.some(event=>event.kind==='damage'&&event.target.kind==='minion'));
    assert.equal(play.next.players[1].board.length,0);
    assert.equal(play.next.players[1].health,state.players[1].health);
  }
});

test('armor is applied before the original hero is hit and lethal prevention is contact, not cancellation',()=>{
  const state=fixture('ice_barrier'),play=run(state),plan=play.plan(0);
  const armor=plan.frames.find(f=>f.room?.state?.opponent.armor===8);
  assert.ok(armor&&armor.at<plan.frames.find(f=>f.motion?.kind==='contact')!.at);
  assert.equal(play.next.players[1].armor,5);
  const lethal=fixture();lethal.players[1].health=2;lethal.players[1].secrets=[{cardId:'ice_block',instanceId:'private'}];
  const intercepted=run(lethal);
  assert.equal(intercepted.animation.blocked,undefined);
  assert.equal(intercepted.next.players[1].health,2);
  assert.ok(intercepted.plan(0).frames.some(f=>f.fx?.prevention==='면역'));
});

test('rejected action, invalid record and disconnect cannot leave presentation callbacks behind',()=>{
  const state=fixture('freeze_trap');
  const rejected=recordBattlePresentation(state,'BATTLE');
  assert.throws(()=>applyAction(state,0,{...attack,attackerId:'missing'},{visualFrame:rejected.visualFrame}));
  const {next,animation}=run(state);
  const origin=view(state,0),destination=view(next,0,animation),timers=new Set<ReturnType<typeof setTimeout>>();
  const clock={schedule:(_fn:()=>void,_ms:number)=>{
    const timer={} as ReturnType<typeof setTimeout>;timers.add(timer);return timer;
  },cancel:(timer:ReturnType<typeof setTimeout>)=>{timers.delete(timer);}};
  let latest=origin,invalidations=0;
  const timeline=new PlaybackTimeline(origin,v=>{latest=v;},()=>{},clock,()=>0,frame=>{if(!frame)invalidations++;});
  timeline.receive(destination,true);
  assert.ok(timers.size>0);
  timeline.receive(destination,false);
  assert.equal(timers.size,0);
  assert.equal(latest.state?.revision,next.revision);
  assert.equal(invalidations,1);
  const malformed={...animation,presentation:{...animation.presentation!,complete:false}};
  assert.equal(makePresentationPlan(origin,destination,malformed,0),null);
});

test('pirate shots reach the target before public damage without moving or marking the shooter immune',async()=>{
  const {PIRATE_CARDS}=await import('../../../packages/engine/src/pirate-cards.ts');
  const state=fixture();
  const pistol=PIRATE_CARDS.find(card=>card.id==='pirate_trial_deck_pistol')!;
  state.catalog={...state.catalog,[pistol.id]:pistol};
  state.players[0].weapon={cardId:pistol.id,attack:2,durability:1};
  state.players[0].heroAttacksRemaining=1;
  state.players[1].board=[{cardId:'wolf',instanceId:'target-wolf',attack:3,health:2,maxHealth:2,attacksRemaining:1}];
  const play=run(state,{type:'heroAttack',target:{kind:'minion',instanceId:'target-wolf'}});
  assert.equal(play.animation.ranged,true);
  for(const seat of [0,1] as const){
    const frames=play.plan(seat).frames;
    assert.deepEqual(frames.flatMap(frame=>frame.motion?[frame.motion.kind]:[]),['prepare','projectile','contact']);
    const shot=frames.find(frame=>frame.motion?.kind==='projectile')!;
    const damage=frames.find(frame=>frame.fx?.animation.events?.some(event=>event.kind==='damage'&&event.target.kind==='minion'))!;
    assert.ok(shot.at+shot.motion!.duration<=damage.at);
    assert.equal(frames.some(frame=>frame.fx?.prevention?.includes('면역')),false);
  }
  assert.equal(play.next.players[0].health,state.players[0].health);
  assert.equal(play.next.players[0].weapon,null);
  assert.equal(play.next.players[1].health,state.players[1].health-2);
});

test('D246 advances each actual projectile and death before the next shot, holding the card through exit',()=>{
  const state=fixture();
  state.players[0].mana=10;
  state.players[0].hand=[{cardId:'starlight_barrage',instanceId:'missiles'}];
  state.players[1].board=[{cardId:'wolf',instanceId:'first',attack:3,health:1,maxHealth:2,attacksRemaining:1},
    {cardId:'wolf',instanceId:'second',attack:3,health:3,maxHealth:3,attacksRemaining:1}];
  const play=run(state,{type:'playCard',instanceId:'missiles'}),plan=play.plan(0);
  const flights=plan.frames.filter(f=>f.fx?.animation.kind==='spell'&&f.fx.animation.target);
  const hits=plan.frames.filter(f=>f.fx?.animation.events?.some(e=>e.kind==='damage'));
  assert.equal(flights.length,3);
  assert.equal(hits.length,3);
  assert.equal(flights[0].at,1100);
  for(const [i,flight] of flights.entries())assert.equal(hits[i].at-flight.at,650);
  const death=plan.frames.find(f=>f.fx?.animation.events?.some(e=>e.kind==='death'));
  assert.ok(death);
  assert.ok(plan.duration>=5400&&plan.duration<=5600);
  assert.ok(hits.some(frame=>frame.fx?.labelOffset));
});
