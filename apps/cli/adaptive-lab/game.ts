import { parentPort, workerData } from 'node:worker_threads';
import { createHash } from 'node:crypto';
import type { Catalog, Deck, PlayerId } from '../../../packages/engine/src/index.ts';
import { adaptiveMatch } from '../adaptive-policy.ts';
import type { AdaptiveStudyOptions, Strategy } from '../adaptive-policy.ts';

export interface GameJob extends AdaptiveStudyOptions {
  decks: [Deck, Deck];
  own: Strategy;
  seed: number;
  seat: PlayerId;
  strength: number;
  nodes: number;
  trace: boolean;
  traceActions?: boolean;
}
type ActionObserver = NonNullable<Parameters<typeof adaptiveMatch>[9]>;
export function runGame(catalog: Catalog, job: GameJob, observe?: ActionObserver) {
  const start = process.threadCpuUsage();
  const {decks, own, seed, seat, strength, trace, nodes, traceActions, ...study} = job;
  const actions = traceActions ? createHash('sha256') : undefined;
  const result = adaptiveMatch(catalog, decks, own, seed, seat, strength, trace, nodes, study,
    actions || observe ? (actor, revision, action, turn) => {
      actions?.update(JSON.stringify([actor, revision, action]));
      observe?.(actor,revision,action,turn);
    } : undefined);
  const actionHash = actions?.digest('hex');
  const {user, system} = process.threadCpuUsage(start);
  return {...result, cpuMicros: user + system, ...(actionHash && {actionHash})};
}
export type GameResult = ReturnType<typeof runGame> & {reusedOpeningResult?: true};
export type GameWork = GameJob[] | {openingPairs: readonly (readonly [GameJob, GameJob])[]};

function comparableJob(job: GameJob) {
  const {trace, referenceStrength, openingSearch, ...settings}=job;
  const {valueDevelopmentDeniedByClear, ...commonSearch}=openingSearch ?? {};
  return JSON.stringify(Object.entries({...settings,openingSearch:commonSearch})
    .filter(([,value])=>value!==undefined && value!==false)
    .sort(([left],[right])=>left.localeCompare(right)));
}

/** These experiments change search only during turns 1–4. An identical
 * accepted action sequence hands off the same game state to identical policies. */
export function runMatchedOpening(catalog: Catalog, [baselineJob, candidateJob]: readonly [GameJob, GameJob]): GameResult[] {
  const option = candidateJob.openingSearch?.valueDevelopmentDeniedByClear;
  if ((option !== 'early-empty' && option !== 'early-empty-curve')
      || baselineJob.openingSearch?.valueDevelopmentDeniedByClear
      || (candidateJob.referenceStrength??0) !== baselineJob.strength
      || comparableJob(baselineJob) !== comparableJob(candidateJob)) {
    throw Error('An equivalent opening continuation requires identical jobs apart from the early forecast.');
  }
  const through = 4;
  const actions: string[] = [];
  const baseline = runGame(catalog,baselineJob,(actor,revision,action,turn)=>{
    if (turn <= through) actions.push(JSON.stringify([actor,revision,action]));
  });
  const matched = Symbol('matched opening');
  const start = process.threadCpuUsage();
  let index = 0;
  let same = !baseline.truncated;
  try {
    const candidate=runGame(catalog,candidateJob,(actor,revision,action,turn)=>{
      if (!same) return;
      if (turn > through) {
        if (index === actions.length) throw matched;
        same = false;
        return;
      }
      same = actions[index++] === JSON.stringify([actor,revision,action]);
    });
    return [baseline,candidate];
  } catch (error) {
    if (error !== matched) throw error;
    const {user,system}=process.threadCpuUsage(start);
    return [baseline,{...baseline,cpuMicros:user+system,reusedOpeningResult:true}];
  }
}

if (parentPort) {
  const port = parentPort;
  const catalog = workerData as Catalog;
  port.on('message', (work: GameWork) => {
    try {
      port.postMessage(Array.isArray(work) ? work.map(job => runGame(catalog, job))
        : work.openingPairs.flatMap(pair=>runMatchedOpening(catalog,pair)));
    } catch (error) {
      port.postMessage({error: String(error)});
    }
  });
}
