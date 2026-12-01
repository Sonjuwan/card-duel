import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { applyAction, createGame, getPlayerView, rankBotActions, deckCards, strategicDeck, validateDeck } from '../../../packages/engine/src/index.ts';
import type { Deck, HeroClass } from '../../../packages/engine/src/index.ts';
import { responseWeights, strategies, styles } from '../adaptive-policy.ts';
import type { Strategy } from '../adaptive-policy.ts';
import { runGame } from './game.ts';
import type { GameJob, GameResult } from './game.ts';
import { professions } from './cards.ts';
import type { CardInput } from './cards.ts';

export const protocol = 't032-v2:8f39ae1';
export const defaults = {seed: 638, candidates: [3, 2, 1], groups: [1, 2, 3], independent: 2, nodes: 6, workers: 1, cpu: 75};
export type Settings = typeof defaults;
type Arm = 'ai' | 'deck';
type Candidate = {id: string; strength: number; deck: Deck};
type Group = {seed: number; games: string[]; delta: number | null; change?: GameResult['change']};
type Entry = {candidate: Candidate; groups: Group[]};
type Cell = {models: number[]; deck: Deck};
type Matchup = {ownHero: HeroClass; opponentHero: HeroClass; own: Strategy; opponent: Strategy};
type Active = Matchup & {
  arm: Arm; stage: number;
  baseline: Candidate; entries: Entry[]; review: Group[];
};
type Result = Matchup & {
  generation: number; arm: Arm; candidates: number;
  stages: number[]; baseline: Candidate; winner: Candidate; delta: number | null;
  interval: [number, number] | null; alpha: number; valid: number; expected: number;
  independentEvidence: Group[]; developmentGroups: Group[];
  minimumGroups: number | null; tactics: boolean | null; verdict: string; change?: GameResult['change'];
  played: number; reused: number; cpuMicros: number;
};
type Session = {id:string;origin:string;startedAt:string;savedAt:string;
  playedBefore:number;reusedBefore:number;playedAfter:number;reusedAfter:number};
export type Ledger = {
  protocol: string; settings: Settings; generation: number; cursor: number;
  cells: Record<string, Cell>; cache: Record<string, GameResult>; inheritedGames?: Record<string, GameResult>; results: Result[];
  played: number; reused: number; cpuMicros: number; savedAt: string | null; active: Active | null; sessions?:Session[];
};
export function gameKey(cardHash:string, independent:boolean, job:GameJob, revision=protocol) {
  return createHash('sha256').update(JSON.stringify([revision, cardHash, independent,
    job.decks, job.own, job.strength, job.seed, job.seat, job.nodes, job.trace])).digest('hex');
}
const matchups = professions.flatMap((ownHero, heroIndex) =>
  strategies.flatMap(own => strategies.map(opponent => ({ownHero, heroIndex, own, opponent}))));
export const casesPerGeneration = matchups.length * 2;
export function matchupAt(generation: number, cursor: number): Matchup {
  const {ownHero, heroIndex, own, opponent} = matchups[Math.floor(cursor / 2)];
  const opponentHero = professions[(heroIndex + generation) % professions.length];
  return {ownHero, opponentHero, own, opponent};
}
const keyOf = ({ownHero, opponentHero, own, opponent}: Matchup) => `${ownHero}:${own}:${opponentHero}:${opponent}`;
const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const valid = (groups: Group[]) => groups.flatMap(group => group.delta === null ? [] : [group.delta]);
const score = (entry: Entry) => valid(entry.groups).length ? average(valid(entry.groups)) : -Infinity;

export function settingsFrom(input: Settings): Settings {
  const integer = (value: number, min: number, max: number) => Number.isInteger(value) && value >= min && value <= max;
  if (!integer(input.seed, 0, 0xffffffff) || !integer(input.nodes, 2, 96)
      || !integer(input.workers, 1, 4) || !integer(input.cpu, 10, 100)
      || !integer(input.independent, 1, 5000) || !Array.isArray(input.candidates)
      || !Array.isArray(input.groups) || input.candidates.length !== 3 || input.groups.length !== 3
      || !input.candidates.every((n, i, a) => integer(n, 1, 24) && (i === 0 || n <= a[i - 1]))
      || !input.groups.every((n, i, a) => integer(n, 1, 5000) && (i === 0 || n >= a[i - 1]))) {
    throw Error('후보 수는 감소, 누적 묶음 수는 증가 순서로 입력하세요. 작업자는 1–4, CPU는 10–100%입니다.');
  }
  return input;
}

export function atomicJson(path: string, value: unknown) {
  const temporary = path + '.tmp';
  writeFileSync(temporary, JSON.stringify(value), {flush:true});
  renameSync(temporary, path);
}

export class Research {
  readonly ledger: Ledger;
  readonly path: string;

  readonly cards: CardInput;
  inheritedLookup?: (key:string)=>GameResult|undefined;
  session?: Omit<Session,'savedAt'|'playedAfter'|'reusedAfter'>;

  constructor(cards: CardInput, settings: Settings, directory: string) {
    this.cards = cards;
    settingsFrom(settings);
    mkdirSync(directory, {recursive: true});
    this.path = join(directory, cards.hash + '.t032-v2.json');
    this.ledger = existsSync(this.path) ? JSON.parse(readFileSync(this.path, 'utf8')) : {
      protocol, settings, generation: 1, cursor: 0, cells: {}, cache: {}, results: [],
      played: 0, reused: 0, cpuMicros: 0, active: null, savedAt: null,
    };
    if (this.ledger.protocol !== protocol) throw Error('저장 연구의 실행 리비전이 다릅니다.');
    settingsFrom(this.ledger.settings);
  }

  save() {
    this.ledger.savedAt = new Date().toISOString();
    if(this.session) {
      const sessions=this.ledger.sessions??=[];
      const current={...this.session,savedAt:this.ledger.savedAt,playedAfter:this.ledger.played,reusedAfter:this.ledger.reused};
      if(sessions.at(-1)?.id===this.session.id) sessions[sessions.length-1]=current;
      else sessions.push(current);
    }
    atomicJson(this.path, this.ledger);
  }

  private begin(): Active {
    const {ledger, cards} = this;
    const matchup = matchupAt(ledger.generation, ledger.cursor);
    const {own, ownHero, opponentHero} = matchup;
    const arm: Arm = ledger.cursor % 2 === 0 ? 'ai' : 'deck';
    const key = keyOf(matchup);
    const cell = ledger.cells[key] ??= {
      models: [0, 1],
      deck: strategicDeck(cards.catalog, ownHero, styles[own], ledger.settings.seed),
    };
    const baseline = {id: 'baseline', strength: cell.models[0], deck: cell.deck};
    const entries: Entry[] = [];
    if (arm === 'ai') {
      const records = ledger.results.filter(result => result.arm === 'ai' && result.own === own && result.ownHero === ownHero && result.valid);
      const overall = [...new Set(records.map(result => result.winner.strength))].map(strength => {
        const rows = records.filter(result => result.winner.strength === strength);
        return {strength, coverage: new Set(rows.map(row => row.opponentHero + ':' + row.opponent)).size, gain: average(rows.map(row => row.delta ?? 0))};
      }).sort((a, b) => b.coverage - a.coverage || b.gain - a.gain)[0]?.strength;
      const borrowed = overall;
      for (let i = 0; i < ledger.settings.candidates[0]; i++) {
        const parent = cell.models[i % cell.models.length];
        const mutation = (i % 2 ? -1 : 1) * (.12 + .037 * (ledger.generation % 19) + .11 * i);
        const proposed = i === 0 && borrowed !== undefined && borrowed !== baseline.strength ? borrowed
          : Math.max(0.05, Math.min(2.5, parent + mutation));
        const strength = proposed === baseline.strength ? (proposed < 2.4 ? proposed + .07 : proposed - .07) : proposed;
        entries.push({candidate: {...baseline, strength, id: `ai-${ledger.generation}-${i + 1}`}, groups: []});
      }
    } else {
      const pool = deckCards(cards.catalog, baseline.deck.heroClass);
      const offset = ledger.generation * 37 + ledger.cursor * 11;
      const seen = new Set<string>();
      for (let n = 0; n < pool.length * 30 && entries.length < ledger.settings.candidates[0]; n++) {
        const slot = (offset + Math.floor(n / pool.length)) % 30;
        const picked = pool[(offset + n) % pool.length].id;
        if (baseline.deck.cards[slot] === picked) continue;
        const list = baseline.deck.cards.with(slot, picked);
        const signature = [...list].sort().join(',');
        if (seen.has(signature)) continue;
        const deck = {...baseline.deck, cards: list};
        try { validateDeck(deck, cards.catalog); } catch { continue; }
        seen.add(signature);
        entries.push({candidate: {...baseline, deck, id: `deck-${ledger.generation}-${entries.length + 1}`}, groups: []});
      }
    }
    if (!entries.length) throw Error('이 카드 환경에서 합법적인 교체 후보를 만들 수 없습니다.');
    return {...matchup, arm, stage: 0, baseline, entries, review: []};
  }

  private async group(active: Active, entry: Entry, index: number, independent: boolean): Promise<Group> {
    const {ledger, cards} = this;
    // Reserve disjoint seed slots for each fixture, split and sample index.
    const ordinal = (((ledger.generation - 1) * casesPerGeneration + ledger.cursor) * 2 + Number(independent)) * 5000 + index;
    if (ordinal > 0xffffffff) throw Error('고유 대진 시드 범위를 모두 사용했습니다.');
    const seed = (ledger.settings.seed + Math.imul(ordinal, 0x9e3779b1)) >>> 0;
    const opponent = strategicDeck(cards.catalog, active.opponentHero, styles[active.opponent], seed);
    const jobs = ([0, 1] as const).flatMap(seat => [active.baseline, entry.candidate].map((policy, arm): GameJob => ({
      decks: [policy.deck, opponent], own: active.own, strength: policy.strength, seed, seat,
      nodes: ledger.settings.nodes, trace: arm === 1 && active.arm === 'ai',
    })));
    const keys = jobs.map(job => gameKey(cards.hash,independent,job));
    const missing = new Map<string, GameJob>();
    jobs.forEach((job, i) => {
      const key=keys[i];
      if (Object.hasOwn(ledger.cache,key) || missing.has(key)) return;
      // Imported results can assist development only. An independent sample is
      // either already in the resumed checkpoint or executed in this run.
      const prior=independent?undefined:this.inheritedLookup?.(key) ?? ledger.inheritedGames?.[key];
      if(prior) (ledger.inheritedGames??={})[key]=prior;
      else missing.set(key,job);
    });
    // Stage and candidate comparisons share only identical engine inputs within the same split.
    const results = await this.run([...missing.values()]);
    Array.from(missing.keys()).forEach((key, i) => { ledger.cache[key] = results[i]; });
    ledger.played += results.length;
    ledger.reused += jobs.length - results.length;
    ledger.cpuMicros += results.reduce((sum, result) => sum + result.cpuMicros, 0);
    const [a, b, c, d] = keys.map(key => ledger.cache[key] ?? ledger.inheritedGames?.[key]!);
    return {seed, games:keys, delta: [a,b,c,d].some(result => result.truncated) ? null : (b.score + d.score - a.score - c.score) / 2,
      change: b.change ?? d.change};
  }

  private async run(jobs: GameJob[]): Promise<GameResult[]> {
    const workers = Math.min(jobs.length, this.ledger.settings.workers);
    if (workers <= 1) return jobs.map(job => runGame(this.cards.catalog, job));
    const output: GameResult[] = [];
    await Promise.all(Array.from({length: workers}, async (_, lane) => {
      const indexed = jobs.map((job, index) => ({job, index})).filter(({index}) => index % workers === lane);
      const worker = new Worker(new URL('./game.ts', import.meta.url), {workerData: this.cards.catalog});
      try {
        const result = await new Promise<GameResult[]>((resolve, reject) => {
          worker.once('error', reject);
          worker.once('exit', code => reject(Error(`작업자 종료: ${code}`)));
          worker.once('message', reply => Array.isArray(reply) ? resolve(reply) : reject(Error(reply.error)));
          worker.postMessage(indexed.map(item => item.job));
        });
        indexed.forEach(({index}, i) => { output[index] = result[i]; });
      } finally {
        await worker.terminate();
      }
    }));
    return output;
  }

  async step() {
    const {ledger} = this;
    const current = ledger.active ??= this.begin();
    const stage = current.stage;
    if (stage < 3) {
      const entry = current.entries.find(item => item.groups.length < ledger.settings.groups[stage]);
      if (entry) entry.groups.push(await this.group(current, entry, entry.groups.length, false));
      if (current.entries.every(item => item.groups.length >= ledger.settings.groups[stage])) {
        current.entries.sort((a, b) => score(b) - score(a) || a.candidate.id.localeCompare(b.candidate.id));
        current.entries = current.entries.slice(0, ledger.settings.candidates[stage + 1] ?? 1);
        current.stage++;
      }
    } else {
      const winner = current.entries[0];
      current.review.push(await this.group(current, winner, current.review.length, true));
      if (current.review.length === ledger.settings.independent) this.finish(current, winner);
    }
    this.save();
  }

  private tacticalCheck(active: Active, candidate: Candidate) {
    const catalog = this.cards.catalog;
    const opponent = strategicDeck(catalog, active.opponentHero, styles.control, 638);
    let state = createGame(catalog, [candidate.deck, opponent], {seed: 638, firstPlayer: 0});
    state = applyAction(state, 0, {type:'mulligan', replace:[]});
    state = applyAction(state, 1, {type:'mulligan', replace:[]});
    const minion = deckCards(catalog, candidate.deck.heroClass).find(card => card.kind === 'minion');
    if (!minion) return false;
    state.players[0].hand = [];
    state.players[0].mana = 0;
    state.players[0].board = [{instanceId:'tactical-lethal', cardId:minion.id, attack:4, health:4, maxHealth:4, attacksRemaining:1}];
    state.players[1].health = 3;
    const [action] = rankBotActions(getPlayerView(state, 0), state.catalog, 0, 6, {
      weights: responseWeights(active.own, {aggro:.25, midrange:.25, control:.25, big:.25}, candidate.strength),
      nodeLimit: this.ledger.settings.nodes,
    });
    return !!action && applyAction(state, 0, action).winner === 0;
  }

  private finish(active: Active, winner: Entry) {
    const {ledger} = this;
    const deltas = valid(active.review);
    const n = deltas.length;
    const delta = n ? average(deltas) : null;
    // Summable error spending over all AI/deck reviews. Bounded paired scores are in [-1, 1].
    const attempt = ledger.results.length + 1;
    const alpha = .05 / (attempt * (attempt + 1));
    const error = n ? Math.sqrt(2 * Math.log(2 / alpha) / n) : Infinity;
    const interval: [number, number] | null = delta === null ? null :
      [Math.max(-1, delta - error), Math.min(1, delta + error)];
    const variance = n > 1 ? deltas.reduce((sum, value) => sum + (value - delta!) ** 2, 0) / (n - 1) : null;
    // Planning only: log-tail approximation, conservative floor from the V4 planning example.
    const minimumGroups = variance === null ? null :
      Math.ceil((Math.sqrt(2 * Math.log(1 / alpha)) + .842) ** 2 * Math.max(variance, .0324) / .02 ** 2);
    const tactics = active.arm === 'ai' ? this.tacticalCheck(active, winner.candidate) : null;
    const verdict = tactics === false ? '필수 즉시 승리 전술 실패'
      : n !== active.review.length || n < 2 ? '표본 부족'
      : interval![1] < 0 ? '독립 대진에서 하락'
      : interval![0] <= 0 ? '표본 부족 · 개선 미입증'
      : '개선 신호 · 다른 상성 심사 대기';
    const cell = ledger.cells[keyOf(active)];
    const researchScore = score(winner);
    if (active.arm === 'ai' && tactics && Number.isFinite(researchScore) && delta !== null && delta >= 0) {
      const next = winner.candidate.strength;
      const lead = researchScore > 0 ? next : cell.models[0];
      const diversity = [...new Set([lead, ...cell.models, next])].filter(value => value !== lead)
        .sort((a,b) => Math.abs(b - lead) - Math.abs(a - lead));
      cell.models = [lead, ...diversity.slice(0, 3)];
    }
    if (active.arm === 'deck' && researchScore > 0 && delta !== null && delta >= 0) cell.deck = winner.candidate.deck;
    ledger.results.push({generation: ledger.generation, ownHero: active.ownHero, opponentHero: active.opponentHero, own: active.own, opponent: active.opponent, arm: active.arm,
      candidates: ledger.settings.candidates[0], stages: [...ledger.settings.groups],
      baseline: active.baseline, winner: winner.candidate, delta, interval, alpha, valid: n, expected: active.review.length,
      independentEvidence: active.review, developmentGroups: winner.groups,
      minimumGroups, tactics, verdict, change: winner.groups.find(group => group.change)?.change,
      played: ledger.played, reused: ledger.reused, cpuMicros: ledger.cpuMicros});
    ledger.active = null;
    ledger.cursor++;
    if (ledger.cursor === casesPerGeneration) { ledger.cursor = 0; ledger.generation++; }
  }
}
