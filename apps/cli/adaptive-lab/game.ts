import { parentPort, workerData } from 'node:worker_threads';
import type { Catalog, Deck, PlayerId } from '../../../packages/engine/src/index.ts';
import { adaptiveMatch } from '../adaptive-policy.ts';
import type { Strategy } from '../adaptive-policy.ts';

export interface GameJob {
  decks: [Deck, Deck];
  own: Strategy;
  seed: number;
  seat: PlayerId;
  strength: number;
  nodes: number;
  trace: boolean;
  evidenceGate?: boolean;
  referenceStrength?: number;
  openingReply?: {margin:number; nodesPerMove:number; closeRootsOnly?:boolean; distinctBoard?:boolean; prioritizeThreats?:boolean};
  trackTrades?: boolean;
  openingBalancedBeam?: boolean;
  openingPruneOptions?: boolean;
}
export function runGame(catalog: Catalog, job: GameJob) {
  const start = process.threadCpuUsage();
  const result = adaptiveMatch(catalog, job.decks, job.own, job.seed, job.seat, job.strength, job.trace, job.nodes,
    job.evidenceGate, job.referenceStrength, job.openingReply, job.trackTrades, job.openingBalancedBeam, job.openingPruneOptions);
  const {user, system} = process.threadCpuUsage(start);
  return {...result, cpuMicros: user + system};
}
export type GameResult = ReturnType<typeof runGame>;

if (parentPort) {
  const port = parentPort;
  const catalog = workerData as Catalog;
  port.on('message', (jobs: GameJob[]) => {
    try {
      port.postMessage(jobs.map(job => runGame(catalog, job)));
    } catch (error) {
      port.postMessage({error: String(error)});
    }
  });
}
