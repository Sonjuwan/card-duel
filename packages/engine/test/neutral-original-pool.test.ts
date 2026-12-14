import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {test} from 'node:test';
import {CardStore} from '../../../apps/server/card-store.ts';
import {preD494Catalog,preD494Hashes} from '../../../apps/client/src/pre-d494-catalog.ts';
import {basicDeck} from '../../basic-decks.ts';
import {applyAction,createGame,HERO_TOKENS} from '../src/index.ts';
import type {Action,GameState,Minion,Target} from '../src/index.ts';
import matrix from './t221-approved.json' with {type:'json'};

// [source id, last applicable decision, cost, attack, health] from
// design/master@b25e167 verification/t221-neutral-original-review and D497–D499.
const store=new CardStore();
const {catalog}=store.read('v0.43.0.json');
const original=store.read('v0.32.0.json').catalog;
const deck=basicDeck(catalog,'mage');
const enemy={kind:'hero',player:1} as const;
const pass={type:'endTurn'} as const;
const target=(instanceId:string):Target=>({kind:'minion',instanceId});
const unit=(instanceId:string,attack=2,health=2,cardId='wolf'):Minion=>({instanceId,cardId,attack,health,maxHealth:health,attacksRemaining:1});
function ready(){
  let s=createGame(catalog,[deck,deck],{seed:794,firstPlayer:0});
  for(const seat of [0,1] as const)s=applyAction(s,seat,{type:'mulligan',replace:[]});
  s.players[0].mana=s.players[0].maxMana=10;
  s.players[0].hand=[];
  return s;
}
function play(s:GameState,cardId:string,options:Partial<Extract<Action,{type:'playCard'}>>={}){
  s=structuredClone(s);
  const instanceId='trial-'+s.revision;
  s.players[0].hand.push({cardId,instanceId});
  return applyAction(s,0,{type:'playCard',instanceId,...options});
}

test('T221 both earlier playtests reconstruct the exact catalog hashed at save time',()=>{
  assert.equal(preD494Catalog('invalid'),undefined);
  for(const [index,hash] of preD494Hashes.entries()){
    const saved=preD494Catalog(hash)!;
    const cards=Object.values(saved).filter(c=>c.kind!=='coin'&&!HERO_TOKENS.some(t=>t.id===c.id));
    assert.equal(createHash('sha256').update(JSON.stringify(cards)).digest('hex'),hash);
    assert.equal(saved.wisp.cost,5);
    assert.equal(saved.frost_guard.cost,8);
    assert.equal(!!saved.wr1_apprentice_scrivener,index===0);
    const s=ready();s.catalog=saved;
    s.players[1].board=[unit('a'),unit('b')];
    const after=play(s,'frost_guard',{targets:[target('a'),target('b')]});
    for(const m of after.players[1].board){
      assert.equal(m.frozenThroughTurn,after.turn+1);
      assert.equal(m.boundThroughTurn,undefined);
    }
  }
});

test('T221 stats for all 189; all 156 mapped effect definitions except D497 overrides',()=>{
  const ids=Object.keys(matrix);
  assert.equal(ids.length,189);
  assert.equal(ids.filter(i=>i.startsWith('wr1_')).length,33);
  const effects=(card:object)=>Object.fromEntries(Object.entries(card).filter(([k])=>
    !['id','name','description','detailDescription','rarity','cost','attack','health'].includes(k)));
  for(const [id,[source,,cost,attack,health]] of Object.entries(matrix)){
    const card=catalog[id];
    assert.ok(card.kind==='minion'&&card.class==='neutral'&&card.collectible!==false,id);
    assert.deepEqual([card.cost,card.attack,card.health],[cost,attack,health],id);
    if(String(source).startsWith('VAN_')&&!['chaos_bomber','tower_mage'].includes(id)){
      assert.deepEqual(effects(card),effects(original[id]),id);
    }
  }
});

test('T221 each original minion can be played with a legal target including both discounted giants',()=>{
  const base=ready();
  for(const id of Object.keys(matrix)){
    const s=structuredClone(base),p=s.players[0],c=catalog[id];
    assert.ok(c.kind==='minion');
    p.health=15;
    p.hand=[{instanceId:'small',cardId:'wisp'},{instanceId:'large',cardId:'wolf'}];
    p.board=[unit('ally')];
    s.players[1].board=[{...unit('smallEnemy',2,4,'reef_scout'),keywords:['taunt']},unit('bigEnemy',8,8)];
    const rule=c.targetRule;
    const chosen=rule?.startsWith('friendly')?target('ally'):rule==='anyHero'||rule==='anyCharacter'?enemy:
      rule==='attackAtLeast7Minion'||rule==='highAttackEnemyMinion'?target('bigEnemy'):rule?target('smallEnemy'):undefined;
    const result=play(s,id,c.choices?{choice:1}:chosen?{target:chosen}:{});
    assert.equal(result.revision,s.revision+1,id);
    assert.ok(!result.players[0].hand.some(x=>x.instanceId==='trial-'+s.revision),id);
    assert.ok(result.players[0].mana>=0,id);
  }
});

test('Restored low-cost minions no longer trigger displaced bonus effects',()=>{
  for(const id of ['wisp','recruit','war_construct','river_lizard','silver_gorilla','core_hound','arena_master']){
    const s=ready();
    s.players[0].board=[unit('ally')];
    s.players[1].board=[unit('enemy')];
    const next=play(s,id),p=next.players[0];
    assert.equal(p.board.length,2,id);
    assert.equal(p.board[0].attack,2,id);
    assert.equal(next.players[1].board[0].attack,2,id);
    assert.equal(p.board[1].attacksRemaining,0,id);
  }
  const s=ready();s.players[1].weapon={attack:2,durability:2};
  const next=play(s,'rust_collector');
  assert.equal(next.players[1].weapon,null);
  assert.equal(next.players[0].armor,0);
  assert.equal(play(ready(),'archer',{target:enemy}).players[1].health,29);
  assert.equal(play(ready(),'alexstrasza',{target:enemy}).players[1].health,15);
});

test('Restored summon counts and end-turn or start-turn effects have distinct timing',()=>{
  for(const [id,token] of [['silver_knight','squire_token'],['clockwork_smith','clockwork_token']]){
    const board=play(ready(),id).players[0].board;
    assert.deepEqual(board.map(m=>m.cardId),[id,token]);
    assert.ok(!board[1].keywords?.includes('taunt'));
  }
  const hogger=applyAction(play(ready(),'hogger'),0,pass).players[0].board[1];
  assert.deepEqual([hogger.cardId,hogger.attack,hogger.health],['hogger_gnoll',2,2]);
  assert.ok(hogger.keywords?.includes('taunt'));
  assert.equal(applyAction(play(ready(),'ragnaros'),0,pass).players[1].health,22);
  const end=applyAction(play(ready(),'demolisher'),0,pass);
  assert.equal(end.players[1].health,30);
  assert.equal(applyAction(end,1,pass).players[1].health,28);
});

test('Original deathrattles, taunts and native targeting are applied in combat',()=>{
  for(const id of ['wr1_weir_keeper','wr1_ash_finch','cairne_bloodhoof','plague_gnome','war_construct']){
    const s=ready();s.players[0].health=20;s.players[1].board=[unit('killer',12,20),unit('other',1,3)];
    const next=applyAction(play(s,id),0,pass);
    const defender=next.players[0].board[0];
    const result=applyAction(next,1,{type:'attack',attackerId:'killer',target:target(defender.instanceId)});
    assert.equal(result.players[0].health,id==='wr1_ash_finch'?22:20,id);
    assert.equal(result.players[1].health,id==='plague_gnome'?28:30,id);
    assert.equal(result.players[1].board[1].health,id==='wr1_weir_keeper'?2:3,id);
    assert.deepEqual(result.players[0].board.map(m=>[m.cardId,m.attack,m.health]),id==='cairne_bloodhoof'?[['baine_bloodhoof',4,5]]:[],id);
  }
  for(const id of ['wr1_weir_keeper','wr1_ridge_ox','wr1_marsh_back','frost_guard']){
    assert.ok(play(ready(),id).players[0].board[0].keywords?.includes('taunt'),id);
  }
  const s=ready();s.players[0].board=[unit('ally')];s.players[1].board=[unit('enemy',1,5)];
  const ally=play(s,'wr1_shoal_runner',{target:target('ally')}).players[0].board[0];
  assert.deepEqual([ally.attack,ally.health],[2,4]);
  assert.equal(play(s,'wr1_flint_diver',{target:target('enemy')}).players[1].board[0].health,3);
});
