import { DEFAULT_BOT_WEIGHTS, rankBotActions } from '../../packages/engine/src/index.ts';
import type { Action, BotOptions, BotWeights, DeckStyle, PlayerId, Catalog, Deck, PlayerView } from '../../packages/engine/src/index.ts';
import { cardRoles } from '../../packages/engine/src/deck-strategies.ts';
import { playConfiguredTrainingMatch } from './ai-training-match.ts';
import { matchesOpeningRule, openingPair } from './adaptive-lab/opening-rollout.ts';
import type { OpeningOpportunity, OpeningRollout } from './adaptive-lab/opening-rollout.ts';
import { planOpeningMulligan } from './adaptive-lab/opening-mulligan.ts';

export const strategies = ['aggro', 'midrange', 'control', 'big'] as const;
export type Strategy = typeof strategies[number];
export type PublicDeckEvidence = Record<string, Record<Strategy, number>>;

export const styles: Record<Strategy, DeckStyle> = {
  aggro: 'aggression', midrange: 'practice', control: 'control', big: 'legendary',
};

// Starting policies for the experiment. Deck lists and card IDs are input data.
const ownPlan: Record<Strategy, Partial<BotWeights>> = {
  aggro: { face: 1.5, pressure: 1.25 },
  midrange: { initiative: 1.2, trade: 1.2 },
  control: { hand: 1.2, fatigue: 1.2 },
  big: { handQuality: 1.3, lowHealth: 1.15 },
};
const response: Record<Strategy, Partial<BotWeights>> = {
  aggro: { criticalHealth: 1.35, trade: 1.3, face: .75 },
  midrange: { initiative: 1.15, trade: 1.15 },
  control: { hand: 1.2, face: 1.2 },
  big: { face: 1.35, pressure: 1.2 },
};

export function responseWeights(own: Strategy, estimated: Record<Strategy, number>, strength: number, centerEvidence = false) {
  const weights: BotWeights = { ...DEFAULT_BOT_WEIGHTS };
  for (const key of Object.keys(weights) as Array<keyof BotWeights>) {
    const responseMix = strategies.reduce((sum, strategy) =>
      sum + estimated[strategy] * (response[strategy][key] ?? 1), 0);
    const neutral = centerEvidence ? strategies.reduce((sum,strategy)=>sum+(response[strategy][key]??1),0)/strategies.length : 1;
    weights[key] *= (ownPlan[own][key] ?? 1) * (1 + strength * (responseMix - neutral));
  }
  return weights;
}

function describeChoice(action: Action, view: PlayerView, catalog: Catalog) {
  const instances = [...view.self.board, ...view.opponent.board, ...view.self.hand];
  const name = (id: string) => {
    const card = instances.find(instance => instance.instanceId === id);
    return card ? catalog[card.cardId]?.name ?? card.cardId : id;
  };
  const target = 'target' in action && action.target;
  const targetName = target ? target.kind === 'hero' ? '영웅' : name(target.instanceId) : null;
  if (action.type === 'attack') return {action: '공격', card: name(action.attackerId), target: targetName};
  if (action.type === 'heroAttack') return {action: '영웅 공격', target: targetName};
  if (action.type === 'playCard') {
    const card = view.self.hand.find(instance => instance.instanceId === action.instanceId);
    const removal = card && cardRoles(catalog[card.cardId], catalog).removal > 0;
    return {action: removal ? '제압 카드 사용' : '카드 사용', card: name(action.instanceId), target: targetName};
  }
  return {action: action.type === 'endTurn' ? '턴 종료' : action.type, target: targetName};
}

export type AdaptiveStudyOptions = Pick<BotOptions,
  'openingBalancedBeam' | 'openingPruneOptions' | 'openingPruneRoots' | 'openingTradeFirst' | 'openingHorizon' | 'openingCoinFollowup' | 'openingSearch'> & {
    openingRollout?: OpeningRollout;
    evidenceGate?: boolean;
    referenceStrength?: number;
    trackTrades?: boolean;
    trackOpeningMinion?: boolean;
    seekOpeningMinion?: boolean;
    replaceSpareTwo?: boolean;
    retainStrongerTwo?: boolean;
    openingCurveMulligan?: boolean;
    openingStrategyGates?: {curve:readonly Strategy[]; reply:readonly Strategy[]};
    openingWeight?: {key:keyof BotWeights; multiplier:number};
    opponentNodes?: number;
    openingPressure?: boolean;
    openingRankVersion?: 2 | 3;
    aggroEvidenceScale?: number;
    trackOpeningEvidence?: boolean;
    confidentResponse?: boolean;
    cheapMinionEvidenceOnly?: boolean;
    faceEvidenceThroughTurn?: number;
    centerOpponentEvidence?: boolean;
    publicDeckEvidence?: PublicDeckEvidence;
    openingPassEvidence?: boolean;
    openingPassFaceOnly?: boolean;
    forecastRemoval?: boolean;
    diagnosticOpponentType?: Strategy;
    diagnosticTradeInsteadOfFace?: boolean;
    diagnosticFaceInsteadOfTrade?: boolean;
    faceOnlyAgainstInferredBig?: boolean;
    faceWhenBigRanksFirst?: boolean;
    openingReply?: Omit<NonNullable<BotOptions['openingReply']>, 'observe'>;
  };

export function adaptiveMatch(
  catalog: Catalog, decks: readonly [Deck, Deck], ownStrategy: Strategy, seed: number,
  candidateSeat: PlayerId, strength: number, trace = false, nodes = 24,
  study: AdaptiveStudyOptions = {},
  observeAction?: (actor: PlayerId, revision: number, action: Action, turn: number) => void,
) {
  const {openingRollout, evidenceGate, referenceStrength = 0, openingReply, trackTrades, trackOpeningMinion, seekOpeningMinion, replaceSpareTwo, retainStrongerTwo, openingCurveMulligan, openingStrategyGates, openingWeight, opponentNodes, openingPressure, openingRankVersion, aggroEvidenceScale = 1, trackOpeningEvidence, confidentResponse, cheapMinionEvidenceOnly, faceEvidenceThroughTurn, centerOpponentEvidence, publicDeckEvidence, openingPassEvidence, openingPassFaceOnly, forecastRemoval, diagnosticOpponentType, diagnosticTradeInsteadOfFace, diagnosticFaceInsteadOfTrade, faceOnlyAgainstInferredBig, faceWhenBigRanksFirst, ...searchOptions} = study;
  const ownSearchOptions = searchOptions.openingSearch?.visibleReply && openingStrategyGates
    && !openingStrategyGates.reply.includes(ownStrategy)
    ? {...searchOptions, openingSearch: {...searchOptions.openingSearch, visibleReply:false}} : searchOptions;
  const openingPlan: BotOptions['openingPlan'] = ownSearchOptions.openingSearch?.carryOpeningPlan
    ? {matched: 0, improved: 0} : undefined;
  let change: {
    turn: number; baseline: ReturnType<typeof rankBotActions>[number];
    adaptive: ReturnType<typeof rankBotActions>[number]; probabilities: Record<Strategy, number>;
    baselineWeights: BotWeights; adaptiveWeights: BotWeights;
    choices: ReturnType<typeof describeChoice>[]; revision: number;
  } | undefined;
  let rollout: (OpeningOpportunity & {
    applied: boolean; choices: ReturnType<typeof describeChoice>[];
  }) | undefined;
  let proposed: Action | undefined;
  let earlyTrades = 0, firstTurnMinion = false, changedMulligan = false;
  const opening = {examined: 0, changed: 0, gains: 0};
  const evidence: Record<Strategy, number> = { aggro: 1, midrange: 1, control: 1, big: 1 };
  const logEvidence: Record<Strategy, number> = {aggro:0, midrange:0, control:0, big:0};
  const probabilities = () => {
    const maximum=publicDeckEvidence?Math.max(...Object.values(logEvidence)):0;
    const values=strategies.map(key=>publicDeckEvidence?Math.exp((logEvidence[key]-maximum)*.65):evidence[key]);
    const sum = values.reduce((total, value) => total + value, 0);
    return Object.fromEntries(strategies.map((key,index) => [key, values[index] / sum])) as Record<Strategy, number>;
  };
  let confidentDecisions = 0, lastCompletedOpponentTurn = 0, facePassBonus = 0;
  let forcedTrade: {turn:number; choices:ReturnType<typeof describeChoice>[]} | undefined;
  let openingEvidenceShares: ReturnType<typeof probabilities> | undefined;
  const rank: typeof rankBotActions = (view, cards, actor, level, options) => {
    if((openingPassEvidence||openingPassFaceOnly)&&publicDeckEvidence&&view.phase==='playing'){
      const completed=Math.floor(view.turn/2);
      if(completed>lastCompletedOpponentTurn&&completed<=3){
        lastCompletedOpponentTurn=completed;
        if((view.opponent.cardsPlayedThisTurn??0)===0){
          if(openingPassEvidence)logEvidence.big+=1.5;
          if(openingPassFaceOnly)facePassBonus+=1.5;
        }
      }
    }
    const observed=probabilities();
    const estimated=diagnosticOpponentType&&view.turn<=8
      ? Object.fromEntries(strategies.map(key=>[key,Number(key===diagnosticOpponentType)])) as Record<Strategy,number>
      : observed;
    if(trackOpeningEvidence && !openingEvidenceShares && view.turn>=7) openingEvidenceShares=observed;
    // The four initial pseudocounts carry no observed opponent evidence.
    const evidenceTotal = strategies.reduce((sum, strategy) => sum + evidence[strategy], 0);
    const sorted=confidentResponse&&view.turn<=12?Object.values(estimated).sort((a,b)=>b-a):[];
    const confident=sorted.length>1&&sorted[0]-sorted[1]>=.20;
    if(confident)confidentDecisions++;
    const baseStrength = evidenceGate ? strength * (1 - strategies.length / evidenceTotal) : strength;
    const appliedStrength = confident ? Math.min(2.5,baseStrength*1.5) : baseStrength;
    const adaptiveWeights = responseWeights(ownStrategy, estimated, appliedStrength, centerOpponentEvidence);
    if (openingWeight && view.turn <= (searchOptions.openingHorizon ?? 8)) {
      adaptiveWeights[openingWeight.key] *= openingWeight.multiplier;
    }
    const attack = (board: PlayerView['self']['board']) => board.reduce((sum,minion)=>sum+minion.attack,0);
    const pressure = openingPressure&&ownStrategy==='aggro'&&view.turn<=12
      &&view.self.board.length>view.opponent.board.length
      &&attack(view.self.board)-attack(view.opponent.board)>=3;
    if(pressure)adaptiveWeights.face += .20;
    const rankVersion=view.turn<=8?openingRankVersion:undefined;
    let possibleSpell: string | undefined;
    if(forecastRemoval&&publicDeckEvidence&&openingReply&&view.turn<=8&&view.opponent.handCount>0){
      const types=[...strategies].sort((a,b)=>estimated[b]-estimated[a]);
      if(estimated[types[0]]-estimated[types[1]]>=.20){
        let best=-Infinity;
        for(const [id, evidence] of Object.entries(publicDeckEvidence)){
          const card=cards[id];
          const likelihood=evidence[types[0]];
          if(likelihood<=best||card?.kind!=='spell'||card.cost>view.opponent.maxMana+1||cardRoles(card,cards).removal<=0)continue;
          best=likelihood;
          possibleSpell=id;
        }
      }
    }
    const ranked = rankBotActions(view, cards, actor, level, {...options, weights: adaptiveWeights, ...ownSearchOptions,
      ...(openingPlan && {openingPlan}),
      policyVersion: rankVersion ?? options?.policyVersion,
      openingReply: openingReply && {...openingReply, possibleSpell, observe: (changed, gain) => {
        opening.examined++;
        if (changed) {opening.changed++; opening.gains += gain;}
      }},
    });
    const first = ranked[0];
    if (openingRollout && !rollout) {
      const pair = openingPair(view, cards, ranked, ownStrategy);
      const matches = pair && (openingRollout === 'probe' || matchesOpeningRule(pair.opportunity, openingRollout));
      if (pair && (matches || (openingRollout !== 'probe' && !openingRollout.waitUntilMatch))) {
        rollout = {...pair.opportunity, applied: false,
          choices: [describeChoice(pair.primary, view, cards), describeChoice(pair.alternate, view, cards)]};
        if (matches) {
          proposed = pair.alternate;
          return [proposed, ...ranked.filter(action => action !== proposed)];
        }
      }
    }
    if((diagnosticTradeInsteadOfFace||diagnosticFaceInsteadOfTrade)&&!forcedTrade&&view.turn<=8&&first?.type==='attack'){
      const attacker=view.self.board.find(card=>card.instanceId===first.attackerId);
      const safeTrade=(action:Action)=>{
        if(!attacker||action.type!=='attack'||action.attackerId!==first.attackerId||action.target.kind!=='minion')return false;
        const targetId=action.target.instanceId;
        const target=view.opponent.board.find(card=>card.instanceId===targetId);
        return !!target&&attacker.attack>=target.health&&attacker.health>target.attack
          &&!target.keywords?.includes('divineShield')&&!target.keywords?.includes('poisonous');
      };
      const scaledBig=estimated.big*Math.exp(.65*facePassBonus);
      const total=1-estimated.big+scaledBig;
      const otherTypes=Math.max(estimated.aggro,estimated.midrange,estimated.control);
      const bigInferred=!faceOnlyAgainstInferredBig||(faceWhenBigRanksFirst
        ? scaledBig>otherTypes : scaledBig/total>=.45&&(scaledBig-otherTypes)/total>=.15);
      const alternate=diagnosticTradeInsteadOfFace&&first.target.kind==='hero'?ranked.find(safeTrade)
        :diagnosticFaceInsteadOfTrade&&bigInferred&&safeTrade(first)?ranked.find(action=>
          action.type==='attack'&&action.attackerId===first.attackerId&&action.target.kind==='hero'):undefined;
      if(alternate){
        forcedTrade={turn:view.turn,choices:[describeChoice(first,view,cards),describeChoice(alternate,view,cards)]};
        return [alternate,...ranked.filter(action=>action!==alternate)];
      }
    }
    if (first?.type === 'mulligan' && openingCurveMulligan
        && (!openingStrategyGates || openingStrategyGates.curve.includes(ownStrategy))) {
      const removalWeight = {aggro:.35, midrange:.60, control:.85, big:.85}[ownStrategy];
      const replace = planOpeningMulligan(view, actor, decks[0], cards, first.replace, removalWeight);
      changedMulligan = replace.length !== first.replace.length || replace.some(id => !first.replace.includes(id));
      return [{...first, replace}];
    }
    if(first?.type==='mulligan'&&ownStrategy==='aggro'&&(seekOpeningMinion||replaceSpareTwo)){
      const hand=view.self.hand;
      const hasMinionAtCost=(cost:number)=>hand.some(({cardId})=>
        cards[cardId]?.kind==='minion'&&cards[cardId].cost<=cost);
      let extras:string[]=[];
      if(seekOpeningMinion&&!hasMinionAtCost(2)){
        extras=hand.filter(({cardId})=>{
          const card=cards[cardId];
          return card?.kind==='spell'&&card.cost<=2&&cardRoles(card,cards).removal>0;
        }).map(card=>card.instanceId);
      }
      if(replaceSpareTwo&&actor===view.firstPlayer&&!hasMinionAtCost(1)){
        const twos=hand.filter(({cardId})=>cards[cardId]?.kind==='minion'&&cards[cardId].cost===2);
        if(twos.length>=2){
          if(retainStrongerTwo){
            const body=({cardId}:typeof twos[number])=>{
              const card=cards[cardId];
              return card.kind==='minion'?card.attack+card.health:0;
            };
            twos.sort((left,right)=>body(right)-body(left));
          }
          extras=[twos.at(-1)!.instanceId];
        }
      }
      if(extras.length){
        changedMulligan=true;
        return [{...first,replace:[...new Set([...first.replace,...extras])]}];
      }
    }
    if (trace && !change && (appliedStrength !== referenceStrength || pressure || rankVersion || centerOpponentEvidence || diagnosticOpponentType) && ranked.length) {
      const baselineWeights = responseWeights(ownStrategy, observed, referenceStrength);
      const [baseline] = rankBotActions(view, cards, actor, level, {...options, weights: baselineWeights});
      if (baseline && JSON.stringify(baseline) !== JSON.stringify(ranked[0])) {
        change = {turn: view.turn, revision: view.revision, baseline, adaptive: ranked[0],
          probabilities: estimated, baselineWeights, adaptiveWeights,
          choices: [describeChoice(baseline, view, cards), describeChoice(ranked[0], view, cards)]};
      }
    }
    return ranked;
  };
  const seating = candidateSeat === 0 ? [decks[0], decks[1]] as const : [decks[1], decks[0]] as const;
  const policy=(budget:number)=>({level:6 as const,nodes:budget,responses:0});
  const seatPolicies=opponentNodes===undefined?undefined:candidateSeat===0
    ? [policy(nodes),policy(opponentNodes)] as const : [policy(opponentNodes),policy(nodes)] as const;
  const result = playConfiguredTrainingMatch(catalog,[...seating],{
    seed, classes: [seating[0].heroClass,seating[1].heroClass], styles: [false,false],
    firstPlayer: 0, candidateSeat, candidate: DEFAULT_BOT_WEIGHTS, opponent: DEFAULT_BOT_WEIGHTS,
    nodes, level: 6,
  },undefined,seatPolicies,(event, turn) => {
    if(trackOpeningMinion&&event.owner===candidateSeat&&event.kind==='play'&&event.card.kind==='minion'&&turn===1){
      firstTurnMinion=true;
    }
    if (trackTrades && turn <= 4 && event.kind === 'death'
        && (event.source === 'minion' || event.source === 'weapon') && event.owner !== event.side) {
      earlyTrades += event.owner === candidateSeat ? 1 : -1;
    }
    // Play events may contain the identity of an unrevealed secret.
    if (event.owner === candidateSeat) return;
    if (event.kind === 'attack') {
      if (event.target === 'hero') {
        if (faceEvidenceThroughTurn===undefined||turn<=faceEvidenceThroughTurn) evidence.aggro += .12*aggroEvidenceScale;
      } else evidence.midrange += .12;
      return;
    }
    if (event.kind !== 'play' || event.card.kind === 'secret') return;
    const { card } = event;
    const reference=publicDeckEvidence?.[card.id];
    if(reference)for(const key of strategies)logEvidence[key]+=reference[key];
    const roles = cardRoles(card,catalog);
    evidence.aggro += ((card.cost <= 2 && (!cheapMinionEvidenceOnly || card.kind==='minion') ? .7 : 0) + Math.min(roles.reach,.8) * .4)*aggroEvidenceScale;
    evidence.midrange += card.kind === 'minion' && card.cost >= 3 && card.cost <= 5 ? .9 : 0;
    evidence.control += Math.min(roles.removal + roles.sustain,.9) * .8;
    evidence.big += card.kind === 'minion' && card.cost >= 6 ? 1 : 0;
    if (card.kind === 'spell' && card.effects?.some(effect => effect.kind === 'gainCrystal')) evidence.big += .8;
  },rank,openingRollout || observeAction || openingPlan ? (actor,revision,action,turn) => {
    observeAction?.(actor,revision,action,turn);
    if (actor === candidateSeat && openingPlan?.next && openingPlan.next.first !== action) delete openingPlan.next;
    if (rollout && actor === candidateSeat && revision === rollout.revision && action === proposed) {
      rollout.applied = true;
    }
  } : undefined);
  return { candidateSeat, adaptive: strength !== 0, ...result, change, ...(trackTrades && {earlyTrades}),
    ...(rollout && {rollout}), ...(trackOpeningMinion && {firstTurnMinion, changedMulligan}), ...(openingReply && {opening}), ...(openingEvidenceShares && {openingEvidenceShares}), ...(confidentResponse && {confidentDecisions}), ...(forcedTrade && {forcedTrade}), ...(openingPlan && {retainedOpeningPlans: {matched: openingPlan.matched, improved: openingPlan.improved}}), opponentEvidenceShares: probabilities() };
}
