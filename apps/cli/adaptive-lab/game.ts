import { parentPort, workerData } from 'node:worker_threads';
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
}
export function runGame(catalog: Catalog, job: GameJob) {
  const start = process.threadCpuUsage();
  const {decks, own, seed, seat, strength, trace, nodes, ...study} = job;
  const result = adaptiveMatch(catalog, decks, own, seed, seat, strength, trace, nodes, study);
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
