# Dec 10 approved-pool AI research

D396, D407, D409, D414 and T139, T140, T151, T153, T157. Source design `ba9ed29`, order `780041c`, prior candidate `8ba2f19`. Public game v0.404.1 and card v0.35.0 are the publication baseline. This offline research uses the approved v0.36.0 roster. The old 24 and 160 games are historical.

## Frozen independent comparison

The first development A completed all 40 games with p95 23.11 ms on this Linux host. Against the same fixed opponent, all four arms use level 25, 36 nodes as the nominal search cap, no response search, and the same 54-turn and 650-action limits. Every seed runs both seats. The promotion screen requires at least 50 complete paired seed groups for the main contrast, at least 30 for the pre-mulligan floor, two-sided 95% bounded mean gain lower bound above +2 pp, no observed regression larger than 10 pp in any adequately sampled matchup (minimum 16 pairs), at least 98% completion and candidate p95 at most 1.25 times independent A and below 50 ms. The 50 ms latency budget is an offline reference, not a Windows device measurement. An under-sampled requirement is unreviewed and retains A. The pilot budget cannot reliably resolve small gains.

Use 64 fresh seed groups over 16 style combinations plus four separate fixed Miracle cases. The deck seed namespace and play seed base `931221` differ from development. The Miracle list is pinned and is tracked separately from the four styles. Report all four contrasts and the equal-CPU completed paired prefix. All opponent decks and policies stay the same within a group.

```sh
node apps/cli/four-policy-pilot.ts --mode holdout --seed 931221 --repeats 4 --checkpoint work/holdout.jsonl
```

## Measurements

Across seven recorded comparisons there were **1,230 new games** and no reused games. Earlier intermediate settings have separate local reports. The independent file reopened at **544 reused / 0 newly executed** with its SHA-256 unchanged. The frozen runner hashed exact source bytes. It was started with one trailing blank line in `research-pool.ts` before whitespace cleanup. The archived runner restores that byte for exact checkpoint reopening. The policy, pool, fixtures and scores are identical across that cleanup.

| Independent arm | Games | Score | CPU seconds | p95 ms | Decisions above 50 ms | Draw applications |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| A | 136 | 62 | 78.293 | 20.61 | 12/4,642 | 0 |
| B | 136 | 60 | 82.644 | 24.54 | 29/4,591 | 0 |
| C | 136 | 59 | 81.265 | 22.95 | 37/4,613 | 270 |
| D | 136 | 62 | 80.577 | 23.83 | 31/4,588 | 217 |

All 544 games completed; 68 seat-balanced groups contributed per contrast. B−A **−1.47 pp**, C−A **−2.21 pp**, D−B **+1.47 pp**, D−C **+2.21 pp**. The 95% bounded intervals are respectively −34.41 to +31.47, −35.14 to +30.73, −31.47 to +34.41 and −30.73 to +35.14 pp. The common CPU budget was 78.293 seconds per arm. Its complete paired prefixes returned −0.79, −1.54, +1.59 and +1.54 pp. The within-seat pre-mulligan floor test had 21 qualifying standard-style seed groups per comparison. The 16 matchups had four seed groups each. The timing and game completion gates passed. The floor and per-matchup sample gates remain open. All promotions remain unreviewed and A stays the baseline.

At seed `2655366982`, B replaced 야수의 격노 while A kept it, 요정용 and 맥문을 연 리오. At seed `1697965414`, C considered its sampled move family and played 지휘의 외침 where A first chose a hero attack. The change in choice and final score are separate observations. The Miracle deck uses the pinned 30-card Rogue list, including 경매인, 독칼, 마음가짐, 기습 and SI:7 요원. The aggregate results file records its four opponent groups separately.

The deck-only experiment measured **−6.25 pp** over 16 seat-balanced groups with A fixed. In the separately seeded crossed experiment, policy-only at the base deck was **−3.13 pp**, deck-only at A was **−12.50 pp**, and the interaction was **+21.88 pp**. The paired intervals are wide. The combination is a deck-specific lead for another experiment, and is not eligible for policy promotion. The current regional run fixed Hunter, policy A, both seats, and the seed within each of nine regions. Against common opponents, the player's matched mean differences were rare −4.17 pp, epic +2.78 pp and legendary −5.56 pp. There were 270 completed games. This is a small nine-region deck comparison; the measured scores do not set encounter frequencies.

The v1.0.1 program imports the I262 inventory with provenance. Two of nine unique inherited decks passed the new-pool legality check. Seven remain saved and marked for rebuild. After the fresh A baseline, legal inherited decks are scheduled as a separate comparison. Eight seat-balanced seeds, 64 new games, exercised the two legal historical lists on v0.36.0. B−A was +12.50 pp and C−A and D−B were 0.00 pp; this small exploratory comparison remains unreviewed. Its completed journal SHA-256 is `4324ca9619ed44bce0c2d20042336ad7e31d7082341462208cf6ab92b908e0a4`. The independent journal SHA-256 is `7b76dd1329be3bc3683cfe972799af6dad19cd04de810ef139228d9f3a331327`.

```sh
node apps/cli/four-policy-pilot.ts --mode regions --seed 620010 --checkpoint work/regions.jsonl
node apps/cli/four-policy-pilot.ts --mode deck --seed 720010 --checkpoint work/deck.jsonl
node apps/cli/four-policy-pilot.ts --mode cross --seed 820010 --checkpoint work/cross.jsonl
node apps/cli/four-policy-pilot.ts --mode inherited --seed 994121 --repeats 8 --deck-pair work/inherited-pair.json --checkpoint work/inherited.jsonl
```

The inherited pair holds the unchanged I262 Druid candidate and Mage opponent. The package creates its own inherited-pair file from the currently legal snapshots during session preparation. Read the old environment or run with its original executable when rules differ.

## Implementation and evidence

- Card definitions and roster match the pinned D414 hashes. Base 133, Original 270, neutral Original 135, nine classic classes at 25 each. D412 four restored cards exercised in actual engine actions. The D413 approved research input SHA-256 is `126178b0a1c84a1cf7fa4e68f01f749adde956d95e7f0695e73294a802850664`. Every one of the 135 fixed 30-card lists was legal, held the correct featured opening card and participated in the 270 games. Adventure menu and probability implementation are tracked separately under T156.
- B tests legal development using the visible starting hand, mana and coin; conditional removal, companion and duplicate roles affect replacement scoring. C samples a fixed legal root and target against a common pool of known remaining counts. Each sampled outcome is applied by the engine. The research search scores the allowed short continuation within its nominal node budget. D combines the same switches and budget. Test scenes cover factor separation, hidden ordering, sample inactivity, direct damage, lethal, clear, ramp, dealer draw and fatigue. The complete per-scene blind policy acceptance matrix and unbiased device timing remain unverified.
- Patch test used the same version string with changed cost, a changed generated card, added and retired IDs. The old bytes stayed constant, the retired deck was marked for rebuilding, and returning to the original environment restored its prior checkpoint. New scores stay in a separate environment. Existing program/card/role/deck data are traceable to their source. Cross-engine continuation requires the original program snapshot.
- Engine and research regressions passed 654 tests under Node 24.22.3, and the repository type check passed. Linux verified package checksums, staged installation, preserved journal and rollback. The Windows CI used the packaged CMD launcher under Node 24. See the Windows run for the executed conditions. Customer hardware latency and long-duration reliability remain unverified.
- Package `1.0.1`, ZIP SHA-256 `d020a307a56a1703548cad90aca72c91e82db6328c48025d016166c1c7811ca7`, manifest SHA-256 `7cf34933e1e792a4bc5d451c86ce2e9d3fb7335699b3590f0d67eb310bed4d84`. The approved-pool lookups and trial-selection changes in the newer package did not alter the tested bot-policy hash. The channel and ZIP are in `research-channel/`. Only aggregate results and public inputs are published. Private checkpoint and replays are in `/workspace/scratch/approved-dec10-runs/`. The official game and champion are separate from the research branch.

[Aggregate results](2026-12-10-approved-pool-results.json) · [Windows package smoke](https://github.com/Sonjuwan/card-duel/actions/runs/48578967852)
