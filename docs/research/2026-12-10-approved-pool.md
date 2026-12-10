# Dec 10 approved-pool AI research

D396, D407, D409, D414 and T139, T140, T151, T153, T157. Source design `ba9ed29`, order `780041c`, prior candidate `8ba2f19`. Public game v0.404.1 and card v0.35.0 are the publication baseline. This offline research uses the approved v0.36.0 roster. The old 24 and 160 games are historical.

## Frozen independent comparison

The first development A completed all 40 games with p95 23.11 ms on this Linux host. Against the same fixed opponent, all four arms use level 25, 36 nodes as the nominal search cap, no response search, and the same 54-turn and 650-action limits. Every seed runs both seats. The promotion screen requires at least 50 complete paired seed groups for the main contrast, at least 30 for the pre-mulligan floor, two-sided 95% bounded mean gain lower bound above +2 pp, no observed regression larger than 10 pp in any adequately sampled matchup (minimum 16 pairs), at least 98% completion and candidate p95 at most 1.25 times independent A and below 50 ms. The 50 ms latency budget is an offline reference, not a Windows device measurement. An under-sampled requirement is unreviewed and retains A. The pilot budget cannot reliably resolve small gains.

Use 64 fresh seed groups over 16 style combinations plus four separate fixed Miracle cases. The deck seed namespace and play seed base `931221` differ from development. The Miracle list is pinned and is tracked separately from the four styles. Report all four contrasts and the equal-CPU completed paired prefix. All opponent decks and policies stay the same within a group.

```sh
node apps/cli/four-policy-pilot.ts --mode holdout --seed 931221 --repeats 4 --checkpoint work/holdout.jsonl
```
