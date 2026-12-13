import {emitCombat,observingCombat} from './combat-observation.ts';
import type { GameState,Minion,PlayerId } from './types.ts';
/** Recompute continuous modifiers from living sources. Store deltas separately from permanent buffs. */
export function refreshAuras(s:GameState):void{
  type Positioned={owner:PlayerId;index:number;minion:Minion};
  const board:Positioned[]=[];
  for(const owner of [0,1] as const)s.players[owner].board.forEach((minion,index)=>{if(minion.health>0)board.push({owner,index,minion});});
  const totals=new Map<Minion,{attack:number;health:number}>(board.map(({minion})=>[minion,{attack:0,health:0}]));
  const charge=new Set<Minion>();const rush=new Set<Minion>();const windfury=new Set<Minion>();const weaponBonus=[0,0];
  for(const source of board){
    const card=s.catalog[source.minion.cardId];if(source.minion.silenced||card?.kind!=='minion')continue;
    if(card.chargeWithWeapon&&s.players[source.owner].weapon)charge.add(source.minion);
    if(source.minion.health<source.minion.maxHealth){if(card.enrageWindfury)windfury.add(source.minion);weaponBonus[source.owner]+=card.enrageWeaponAttack??0;}
    if(card.chargeAuraTribe||card.rushAuraTribe)for(const target of board){
      const def=s.catalog[target.minion.cardId];
      if(target.owner!==source.owner||def.kind!=='minion')continue;
      if(def.tribe===card.chargeAuraTribe)charge.add(target.minion);
      if(def.tribe===card.rushAuraTribe&&target.minion!==source.minion)rush.add(target.minion);
    }
    if(card.attackAfterUndeadDeath&&s.activePlayer===source.owner&&s.players[source.owner].undeadDiedOwnTurn===s.turn)totals.get(source.minion)!.attack+=card.attackAfterUndeadDeath;
    if(card.soloAttackBonus&&!board.some(target=>target.owner===source.owner&&target.minion!==source.minion))totals.get(source.minion)!.attack+=card.soloAttackBonus;
    if(card.enrageAttack&&source.minion.health<source.minion.maxHealth)totals.get(source.minion)!.attack+=card.enrageAttack;
    if(card.attackPerOtherTribe){const {tribe,amount}=card.attackPerOtherTribe;totals.get(source.minion)!.attack+=amount*board.filter(t=>{const d=s.catalog[t.minion.cardId];return t.minion!==source.minion&&d.kind==='minion'&&d.tribe===tribe;}).length;}
    for(const aura of card.auras??[])for(const target of board){
      if(target.minion===source.minion)continue;
      if(aura.target!=='allOtherMinions'&&source.owner!==target.owner)continue;
      if(aura.target==='adjacentFriendlyMinions'&&Math.abs(source.index-target.index)!==1)continue;
      const def=s.catalog[target.minion.cardId];if(aura.tribe&&(def?.kind!=='minion'||def.tribe!==aura.tribe))continue;
      if(aura.diverseNeighbors){
        const left=board.find(b=>b.owner===source.owner&&b.index===source.index-1),right=board.find(b=>b.owner===source.owner&&b.index===source.index+1);
        const a=left?s.catalog[left.minion.cardId]:undefined,b=right?s.catalog[right.minion.cardId]:undefined;
        if(a?.kind==='minion'&&b?.kind==='minion'&&a.tribe!=='none'&&b.tribe!=='none'&&a.tribe!==b.tribe){
          const sum=totals.get(target.minion)!;sum.attack+=aura.diverseNeighbors.attack;sum.health+=aura.diverseNeighbors.health;continue;
        }
      }
      const sum=totals.get(target.minion)!;sum.attack+=aura.attack;sum.health+=aura.health;
    }
  }
  for(const id of [0,1] as const){const p=s.players[id],w=p.weapon;if(w){w.attack+=weaponBonus[id]-(w.auraAttack??0);if(weaponBonus[id])w.auraAttack=weaponBonus[id];else delete w.auraAttack;}if(id===s.activePlayer&&p.heroAttacksMadeThisTurn!==undefined){const def=w?.cardId?s.catalog[w.cardId]:undefined;p.heroAttacksRemaining=Math.max(0,(def?.kind==='weapon'&&def.windfury?2:1)-p.heroAttacksMadeThisTurn);}}
  const tracked=observingCombat(s);
  for(const {owner,minion:m} of board){
    const next=totals.get(m)!,da=next.attack-(m.auraAttack??0),dh=next.health-(m.auraHealth??0);
    if(tracked&&owner===s.activePlayer&&(da>0||dh>0)){
      emitCombat(s,{kind:'buff',owner,amount:1});
      if(dh>0)emitCombat(s,{kind:'healthBuff',owner,amount:dh});
    }
    m.attack+=da;m.maxHealth+=dh;m.health=Math.min(m.maxHealth,m.health+dh);m.auraAttack=next.attack;m.auraHealth=next.health;
    const def=s.catalog[m.cardId];
    m.attack+=m.appliedAttackDebuff??0;
    if(!m.silenced&&def.kind==='minion'&&def.attackEqualsHealth)m.attack=Math.max(0,m.health);
    const reduction=Math.min(Math.max(0,m.attack),m.attackDebuffs?.reduce((n,d)=>n+d.amount,0)??0);
    if(reduction)m.appliedAttackDebuff=reduction;else delete m.appliedAttackDebuff;
    m.attack-=reduction;
    const wasWind=m.auraWindfury===true,nowWind=windfury.has(m);if(nowWind)m.auraWindfury=true;else delete m.auraWindfury;
    const hadSpeedAura=Boolean(m.auraCharge||m.auraRush);
    const hasChargeAura=charge.has(m),hasRushAura=rush.has(m);
    if(hasChargeAura)m.auraCharge=true;else delete m.auraCharge;
    if(hasRushAura)m.auraRush=true;else delete m.auraRush;
    if(owner!==s.activePlayer)continue;

    const enteredThisTurn=m.summonedTurn===s.turn;
    const hasSpeedAura=hasChargeAura||hasRushAura;
    const canAttackOnEntry=hasSpeedAura||m.keywords?.includes('charge')||m.keywords?.includes('rush')||m.returnController!==undefined;
    const remaining=Math.max(0,(nowWind||m.keywords?.includes('windfury')?2:1)-(m.attacksMadeThisTurn??0));
    if(wasWind!==nowWind&&(!enteredThisTurn||canAttackOnEntry))m.attacksRemaining=remaining;
    if(enteredThisTurn&&hasSpeedAura)m.attacksRemaining=Math.max(m.attacksRemaining,remaining);
    if(enteredThisTurn&&hadSpeedAura&&!canAttackOnEntry)m.attacksRemaining=0;
  }
}
