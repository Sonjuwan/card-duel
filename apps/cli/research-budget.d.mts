export type Budget={minutes:number|null;cpuMinutes:number;experiments:number};
export const defaultBudget:Readonly<Budget>;
export function validateBudget(b:unknown, options?:{resume?:boolean}):Budget;
export function elapsedBudget(budget:Budget,elapsedMs:number,cpuMicros:number,completed:number,stopping:boolean):Budget&{reason:string|null};
