import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CardStore} from '../../server/card-store.ts';
import {applyAction,createGame,getPlayerView,practiceDeck} from '../../../packages/engine/src/index.ts';
import type {Action,GameState,PlayerId} from '../../../packages/engine/src/index.ts';
import type {BattleAnimation,RoomView} from '../../../packages/protocol.ts';
import {presentationForSeat,recordBattlePresentation} from '../../../packages/battle-presentation.ts';
import {describeAcceptedAction} from '../../../packages/battle-animation.ts';
import {makePresentationPlan} from '../src/battle-presentation-plan.ts';
import {PlaybackTimeline} from '../src/battle-playback.ts';
import {dawnThinkingMs} from '../src/battle-ai-pacing.ts';
import {hasPublicFace} from '../../../packages/protocol.ts';
import {hasActiveHandBonus} from '../src/hand-conditional-cues.ts';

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
function run(state:GameState,action=attack,actor:PlayerId=0){
  const capture=recordBattlePresentation(state,'BATTLE');
  const next=applyAction(state,actor,action,{visualFrame:capture.visualFrame,visualEvent:capture.visualEvent});
  const {events,presentation}=capture.finish(next);
  assert.deepEqual(next,applyAction(state,actor,action),'presentation preserves authoritative result, IDs and RNG');
  const animation=describeAcceptedAction(state,next,actor,action,events,presentation)!;
  assert.equal(presentation.complete,true);
  return {animation,next,plan:(seat:PlayerId,mode:RoomView['mode']='human',animationSpeed:RoomView['animationSpeed']='normal')=>{
    const projected={...animation,presentation:presentationForSeat(presentation,seat)};
    const result=makePresentationPlan({...view(state,seat),mode},{...view(next,seat,projected),mode,animationSpeed},projected);
    assert.ok(result);
    return result;
  }};
}

test('ordinary contact follows the full windup and lunge and stays readable',()=>{
  const state=fixture(),play=run(state),plan=play.plan(0);
  assert.deepEqual(plan.frames.filter(f=>f.motion).map(f=>[f.at,f.motion?.kind,f.motion?.duration]),[
    [0,'prepare',650],[650,'lunge',160],[810,'contact',30],[840,'return',150],
  ]);
  assert.equal(plan.duration,990);
  const impact=plan.frames.find(f=>f.fx?.animation.kind==='attack');
  assert.equal(impact?.fx?.duration,1100);
  assert.equal(impact?.at,810);
});

test('a visible minion trigger launches at the actual victim before applying impact on either side',()=>{
  for(const actor of [0,1] as const){
    const state=fixture();state.activePlayer=actor;
    state.players[actor].board=[{cardId:'knife_juggler',instanceId:'shooter',attack:3,health:2,maxHealth:2,attacksRemaining:0}];
    state.players[1-actor].board=[];
    state.players[actor].hand=[{cardId:'wolf',instanceId:'recruit'}];state.players[actor].mana=10;
    const playback=run(state,{type:'playCard',instanceId:'recruit',position:1},actor);
    for(const seat of [0,1] as const){
      const frames=playback.plan(seat).frames;
      const flight=frames.find(frame=>frame.fx?.projectileFlight);
      assert.equal(flight?.fx?.source?.kind,'minion');
      assert.equal(flight?.fx?.source?.kind==='minion'&&flight.fx.source.instanceId,'shooter');
      assert.deepEqual(flight?.fx?.animation.target,{kind:'hero',player:1-actor});
      const hit=frames.find(frame=>frame.fx?.animation.events?.some(event=>event.kind==='damage'&&event.side===1-actor));
      assert.equal(hit?.at,flight!.at+flight!.fx!.duration);
      assert.equal(playback.next.players[1-actor].health,29);
    }
  }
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
  const state=fixture('ice_barrier');
  state.catalog=new CardStore().read('v0.33.0.json').catalog;
  const play=run(state),plan=play.plan(0);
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
  const timeline=new PlaybackTimeline(origin,v=>{latest=v;},()=>{},clock,frame=>{if(!frame)invalidations++;});
  timeline.receive(destination,true);
  assert.ok(timers.size>0);
  timeline.receive(destination,false);
  assert.equal(timers.size,0);
  assert.equal(latest.state?.revision,next.revision);
  assert.equal(invalidations,1);
  const malformed={...animation,presentation:{...animation.presentation!,complete:false}};
  assert.equal(makePresentationPlan(origin,destination,malformed),null);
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
  state.rng=252; // The first shot kills a minion and the next two hit the hero.
  state.players[0].mana=10;
  state.players[0].hand=[{cardId:'starlight_barrage',instanceId:'missiles'}];
  state.players[1].board=[{cardId:'wolf',instanceId:'first',attack:3,health:1,maxHealth:2,attacksRemaining:1},
    {cardId:'wolf',instanceId:'second',attack:3,health:3,maxHealth:3,attacksRemaining:1}];
  const play=run(state,{type:'playCard',instanceId:'missiles'}),plan=play.plan(0);
  const flights=plan.frames.filter(f=>f.fx?.animation.kind==='spell'&&f.fx.animation.target);
  const hits=plan.frames.filter(f=>f.fx?.animation.events?.some(e=>e.kind==='damage'));
  assert.equal(flights.length,3);
  assert.equal(hits.length,3);
  assert.equal(flights[0].at,800);
  for(const [i,flight] of flights.entries())assert.equal(hits[i].at-flight.at,500);
  const death=plan.frames.find(f=>f.fx?.animation.events?.some(e=>e.kind==='death'));
  assert.ok(death);
  assert.ok(plan.duration>=4000&&plan.duration<=4130);
  assert.ok(hits.some(frame=>frame.fx?.labelOffset));
});

test('draws accelerate within one effect, reset for the next, and keep hand identities private',()=>{
  const state=fixture();
  const spell={id:'presentation_draw',name:'드로우',kind:'spell',class:'mage',rarity:'basic',cost:0,
    description:'',effects:[{kind:'draw',amount:4},{kind:'draw',amount:2},{kind:'draw',amount:1,side:'enemy'}]} as const;
  state.catalog={...state.catalog,[spell.id]:{...spell,effects:[...spell.effects]}};
  state.players[0].hand=[{cardId:spell.id,instanceId:'draw-spell'}];
  state.players[0].deck=Array.from({length:6},(_,i)=>({cardId:'wolf',instanceId:'OWN_DRAW_'+i}));
  state.players[1].deck=[{cardId:'wolf',instanceId:'ENEMY_DRAW'}];
  const play=run(state,{type:'playCard',instanceId:'draw-spell'});
  assert.doesNotMatch(JSON.stringify(play.animation),/OWN_DRAW|ENEMY_DRAW/);
  const owner=play.plan(0).frames.filter(frame=>frame.fx?.drawFlight);
  assert.deepEqual(owner.map(frame=>frame.fx!.duration),[540,540,540,280,540,540,540]);
  assert.deepEqual(owner.slice(0,6).map(frame=>frame.room?.state?.self.deckCount),[5,4,3,2,1,0]);
  assert.deepEqual(owner.slice(0,6).map(frame=>frame.room?.state?.self.hand.length),[1,2,3,4,5,6]);
  assert.equal(owner[3].at-owner[2].at,540);
  assert.equal(owner[4].at-owner[3].at,280);
  assert.equal(owner[6].fx?.drawArrivalId,undefined);
  const opponent=play.plan(1).frames.filter(frame=>frame.fx?.drawFlight);
  assert.ok(opponent.slice(0,6).every(frame=>!frame.fx?.drawArrivalId));
  assert.equal(opponent[6].fx?.drawArrivalId,'ENEMY_DRAW');
});

test('burned deck cards remain distinct from fatigue and do not increase hand size',()=>{
  const state=fixture();
  state.players[0].heroClass='warlock';
  state.players[0].mana=10;
  state.players[0].hand=Array.from({length:10},(_,i)=>({cardId:'wolf',instanceId:'HELD_'+i}));
  state.players[0].deck=[{cardId:'wolf',instanceId:'BURNED'}];
  const play=run(state,{type:'heroPower'});
  const draw=play.plan(0).frames.find(frame=>frame.fx?.drawFlight);
  assert.equal(draw?.room?.state?.self.hand.length,10);
  assert.equal(draw?.room?.state?.self.deckCount,0);
  assert.equal(draw?.fx?.drawArrivalId,undefined);
  assert.ok(draw?.fx?.animation.events?.some(event=>event.kind==='draw'&&event.burned));
  assert.doesNotMatch(JSON.stringify(play.animation),/BURNED/);
  state.players[0].deck=[];
  const fatigue=run(state,{type:'heroPower'}).plan(0).frames;
  assert.ok(fatigue.some(frame=>frame.fx?.animation.events?.some(event=>event.kind==='fatigue')));
  assert.ok(!fatigue.some(frame=>frame.fx?.drawFlight));
});

test('D250 Frostbolt flies toward the recorded target before applying damage and freeze together',()=>{
  const state=fixture();
  state.players[0].mana=10;
  state.players[0].hand=[{cardId:'ice_shard',instanceId:'frostbolt'}];
  state.players[1].board=[{cardId:'wolf',instanceId:'target',attack:3,health:6,maxHealth:6,attacksRemaining:1}];
  const target={kind:'minion',instanceId:'target'} as const;
  const result=run(state,{type:'playCard',instanceId:'frostbolt',target});
  const plan=result.plan(0);
  const flight=plan.frames.find(frame=>frame.fx?.projectileFlight&&frame.fx.animation.spellMotion==='projectile');
  assert.ok(flight);
  assert.deepEqual(flight.fx?.animation.target,target);
  assert.equal(flight.fx?.duration,480);
  const hit=plan.frames.find(frame=>frame.fx?.animation.events?.some(event=>event.kind==='damage'));
  const frozen=plan.frames.find(frame=>frame.room?.state?.opponent.board[0]?.frozenThroughTurn!==undefined);
  assert.equal(hit?.at,flight.at+480);
  assert.equal(frozen?.at,hit?.at);
  assert.equal(result.next.players[1].board[0].health,3);
  assert.equal(plan.duration,2000);
});

test('opening turn banner completes before the recorded draw is shown',()=>{
  const state=fixture();
  const plan=run(state,{type:'endTurn'}).plan(0);
  const banner=plan.frames.find(frame=>frame.turn);
  const draw=plan.frames.find(frame=>frame.fx?.drawFlight);
  assert.deepEqual(banner?.turn,{side:1,duration:1000});
  assert.ok(banner&&draw&&draw.at>=banner.at+1000);
});

test('projectile hero powers fly toward their engine-selected targets',()=>{
  for(const heroClass of ['mage','hunter','pirate'] as const){
    const state=fixture();
    state.players[0].heroClass=heroClass;
    state.players[0].mana=10;
    const target={kind:'minion',instanceId:'power-target'} as const;
    state.players[1].board=[{cardId:'wolf',instanceId:'power-target',attack:2,health:4,maxHealth:4,attacksRemaining:0}];
    const plan=run(state,{type:'heroPower',...(heroClass==='mage'?{target}:{})}).plan(0);
    const shot=plan.frames.find(frame=>frame.fx?.projectileFlight&&frame.fx.animation.kind==='power');
    const impact=plan.frames.find(frame=>frame.fx?.animation.events?.some(event=>event.kind==='damage'));
    assert.ok(shot&&impact,heroClass);
    assert.ok(shot.fx?.animation.target);
    assert.equal(impact.at-shot.at,480);
  }
});

test('D291: overkill displays the full hit and negative health without changing the match result',()=>{
  const state=fixture();
  state.players[0].board[0].attack=5;
  state.players[1].health=2;
  state.players[1].armor=1;
  const played=run(state);
  assert.equal(played.next.players[1].health,0);
  assert.equal(played.next.winner,0);
  const hit=played.plan(0).frames.find(frame=>frame.fx?.animation.kind==='attack');
  assert.equal(hit?.room?.state?.opponent.health,-2);
  assert.ok(hit?.fx?.animation.events?.some(event=>event.kind==='damage'&&event.amount===5&&event.lethalHealth===-2));
});

test('D290: a dead attacker never returns and the next action waits for the departure',()=>{
  const state=fixture();
  state.players[1].board=[{cardId:'wolf',instanceId:'defender',attack:5,health:7,maxHealth:7,attacksRemaining:0}];
  const played=run(state,{type:'attack',attackerId:'attacker',target:{kind:'minion',instanceId:'defender'}});
  const plan=played.plan(0);
  assert.ok(!plan.frames.some(frame=>frame.motion?.kind==='return'));
  const departure=plan.frames.find(frame=>frame.fx?.animation.events?.some(event=>event.kind==='death'&&event.target.kind==='minion'&&event.target.instanceId==='attacker'));
  assert.ok(departure?.fx);
  assert.ok(plan.duration>=departure.at+departure.fx.duration);
});

test('D278: enemy armor power is spent at launch and applies armor at the effect',()=>{
  const state=fixture();
  state.players[0].heroClass='warrior';
  state.players[0].mana=2;
  const played=run(state,{type:'heroPower'});
  const plan=played.plan(1);
  assert.equal(plan.frames[0].room?.state?.opponent.heroPowerUsed,true);
  assert.equal(plan.frames[0].room?.state?.opponent.armor,0);
  assert.ok(plan.frames.some(frame=>frame.at>0&&frame.room?.state?.opponent.armor===2));
});

test('D292: ordinary fallback effects do not glow; the activated bonus does',()=>{
  const state=fixture();
  const hand={cardId:'cold_blade',instanceId:'conditional'};
  state.players[0].hand=[hand];
  assert.equal(hasActiveHandBonus(catalog[hand.cardId],hand,getPlayerView(state,0),catalog),false);
  state.players[0].cardsPlayedThisTurn=1;
  assert.equal(hasActiveHandBonus(catalog[hand.cardId],hand,getPlayerView(state,0),catalog),true);
});

test('Kill Command highlights only with a friendly Beast and agrees with its resolved damage',()=>{
  for(const [ally,damage] of [['reef_scout',3],['wolf',5]] as const){
    const state=fixture();
    state.players[0].board[0].cardId=ally;
    state.players[1].board=[{cardId:'wolf',instanceId:'enemy-beast',attack:3,health:2,maxHealth:2,attacksRemaining:0}];
    state.players[0].mana=10;
    const hand={cardId:'wild_arrow',instanceId:'command'};
    state.players[0].hand=[hand];
    const hp=state.players[1].health;
    state.players[1].armor=0;
    assert.equal(hasActiveHandBonus(catalog.wild_arrow,hand,getPlayerView(state,0),catalog),damage===5);
    const next=applyAction(state,0,{type:'playCard',instanceId:hand.instanceId,target:{kind:'hero',player:1}});
    assert.equal(hp-next.players[1].health,damage);
  }
});

test('overdraw identifies only cards actually burned, in order and for both seats',()=>{
  const state=fixture();
  const spell={id:'overdraw',name:'드로우',kind:'spell',class:'mage',rarity:'basic',cost:0,
    description:'',effects:[{kind:'draw',amount:2},{kind:'draw',amount:4,side:'enemy'}]} as const;
  state.catalog={...state.catalog,[spell.id]:{...spell,effects:[...spell.effects]}};
  state.players[0].hand=[{cardId:spell.id,instanceId:'draw-spell'},
    ...Array.from({length:9},(_,i)=>({cardId:'wolf',instanceId:'own-'+i}))];
  state.players[1].hand=Array.from({length:10},(_,i)=>({cardId:'wolf',instanceId:'opponent-'+i}));
  state.players[0].deck=[{cardId:'wisp',instanceId:'KEPT_DRAW'},{cardId:'ogre',instanceId:'OWN_OVERDRAW'}];
  state.players[1].deck=['archer','recruit','wolf','squire'].map((cardId,i)=>({cardId,instanceId:'ENEMY_OVERDRAW_'+i}));
  const play=run(state,{type:'playCard',instanceId:'draw-spell'});
  assert.doesNotMatch(JSON.stringify(play.animation),/KEPT_DRAW|OWN_OVERDRAW|ENEMY_OVERDRAW|wisp/);
  for(const seat of [0,1] as const){
    const frames=play.plan(seat).frames.filter(frame=>frame.fx?.drawFlight);
    const draws=frames.map(frame=>frame.fx?.animation.events?.[0]);
    assert.deepEqual(draws.map(draw=>draw?.kind==='draw'?draw.burnedCardId:undefined),
      [undefined,'ogre','archer','recruit','wolf','squire']);
    assert.deepEqual(frames.map(frame=>frame.fx?.duration),[540,1260,1260,1260,1260,980]);
    for(let i=1;i<frames.length;i++)assert.ok(frames[i].at>=frames[i-1].at+frames[i-1].fx!.duration);
  }
  assert.deepEqual(play.next.players.map(player=>[player.hand.length,player.deck.length]),[[10,0],[10,0]]);
});

test('D381 classifies all first-action ranges and preserves the instant setting',()=>{
  const situation={phase:'playing',acted:false,boardCount:0,danger:false};
  const cases=[
    [1,true,false,500,800],
    [3,false,false,1000,2000],
    [6,false,false,2000,3000],
    [12,false,false,3000,5000],
    [8,false,true,4000,6000],
  ] as const;
  for(const [legalActions,ends,lethal,low,high] of cases){
    const numbers=Array.from({length:20},(_,i)=>dawnThinkingMs(situation,{legalActions,lethal},ends,'normal',28,i));
    assert.ok(numbers.every(ms=>ms>=low&&ms<=high),JSON.stringify(numbers));
    assert.ok(Math.max(...numbers)-Math.min(...numbers)>(high-low)*.7);
    assert.equal(dawnThinkingMs(situation,{legalActions,lethal},ends,'instant',28,1),0);
  }
  assert.equal(dawnThinkingMs({...situation,acted:true},{legalActions:4,lethal:false},false,'normal',28,1),0);
});

test('D382/D385 starts Frostbolt charge after a full independent AI aim, then applies damage and freeze at contact',()=>{
  const state=fixture();
  state.activePlayer=1;
  state.players[1].heroClass='mage';
  state.players[1].mana=10;
  state.players[1].hand=[{cardId:'ice_shard',instanceId:'frostbolt'}];
  Object.assign(state.players[0].board[0],{health:5,maxHealth:5,transformedBaseHealth:5});
  const target={kind:'minion',instanceId:'attacker'} as const;
  const result=run(state,{type:'playCard',instanceId:'frostbolt',target},1);
  for(const speed of ['normal','fast'] as const){
    const plan=result.plan(0,'bot',speed);
    const phases=plan.frames.filter(f=>f.aim!==undefined);
    const [draw,hold,fade,clear]=phases;
    const charge=plan.frames.find(f=>f.fx?.projectileCharge)!;
    const flight=plan.frames.find(f=>f.fx?.projectileFlight)!;
    const hit=plan.frames.find(f=>f.fx?.animation.events?.some(e=>e.kind==='damage'))!;
    assert.deepEqual(phases.map(f=>f.aim?.phase??null),['draw','hold','fade',null]);
    assert.ok(draw.at>0);
    assert.equal(fade.at-hold.at,speed==='fast'?660:1200);
    assert.equal(clear.at-fade.at,fade.aim?.duration);
    assert.ok(clear.at<charge.at);
    assert.equal(flight.at-charge.at,speed==='fast'?440:800);
    assert.equal(hit.at-flight.at,speed==='fast'?264:480);
    assert.equal(hit.room?.state?.self.board[0].health,2);
    assert.equal(hit.room?.state?.self.board[0].frozenThroughTurn,result.next.players[0].board[0].frozenThroughTurn);
    assert.notEqual(hit.room?.state?.self.board[0].frozenThroughTurn,undefined);
  }
  assert.ok(result.plan(1,'bot').frames.every(f=>f.aim===undefined));
});

test('D384 reveals each side’s coin and stages the real capped mana change',()=>{
  for(const actor of [0,1] as const)for(const mana of [1,10]){
    const state=fixture();
    state.activePlayer=actor;
    state.players[actor].maxMana=mana;
    state.players[actor].mana=mana;
    state.players[actor].hand=[{cardId:'__coin',instanceId:'test-coin'}];
    const play=run(state,{type:'playCard',instanceId:'test-coin'},actor);
    const plan=play.plan(0,'bot');
    const changed=plan.frames.find(f=>f.room?.state&&f.room.state[actor===0?'self':'opponent'].mana>mana);
    assert.equal(hasPublicFace(play.animation),true);
    assert.equal(plan.duration,2000);
    assert.equal(changed?.at,mana===1?400:undefined);
    assert.equal(play.next.players[actor].mana,Math.min(10,mana+1));
  }
});

test('D381 shows separate AI cards at 2.6s and grants a long effect its 400ms closing beat',()=>{
  const state=fixture();
  state.activePlayer=1;
  state.players[1].mana=10;
  state.players[1].hand=['__coin','wisp','starlight_barrage','wisp'].map((cardId,index)=>({cardId,instanceId:'paced-'+index}));
  let time=0,id=0;
  const timers=new Map<number,{at:number;fn:()=>void}>();
  const clock={
    now:()=>time,
    schedule:(fn:()=>void,ms:number)=>{
      timers.set(++id,{at:time+ms,fn});
      return id as unknown as ReturnType<typeof setTimeout>;
    },
    cancel:(handle:ReturnType<typeof setTimeout>)=>timers.delete(Number(handle)),
  };
  const botView=(s:GameState,animation?:BattleAnimation):RoomView=>({...view(s,0,animation),mode:'bot'});
  const shown:{card:string;at:number}[]=[];
  const timeline=new PlaybackTimeline(botView(state),()=>{},cue=>{
    if(cue?.animation.cardId)shown.push({card:cue.animation.cardId,at:time});
  },clock);
  let current=state,long=0;
  for(let i=0;i<4;i++){
    const play=run(current,{type:'playCard',instanceId:'paced-'+i},1);
    if(i===2)long=play.plan(0,'bot').effectsEnd;
    timeline.receive(botView(play.next,{...play.animation,presentation:presentationForSeat(play.animation.presentation,0)}),true);
    current=play.next;
  }
  while(timers.size){
    const [handle,beat]=[...timers].sort(([,a],[,b])=>a.at-b.at)[0];
    timers.delete(handle);time=beat.at;beat.fn();
  }
  assert.deepEqual(shown.map(x=>x.card),['__coin','wisp','starlight_barrage','wisp']);
  assert.deepEqual(shown.map(x=>x.at),[0,2600,5200,5200+long+400]);
});
