# 웨이룬 AI 연구 저장과 재개

매시간 실행은 연구를 재개하는 단위다. 한 실험이 끝나면 결과와 파일 해시, 원격 커밋, 다음 재개 위치를 기록하고 같은 회차에서 이어서 실제 작업을 진행한다.

- 시작할 때 최신 통합 기획, 연구 브랜치와 로컬 원장을 대조한다. 현재 실행 중인 작업의 잠금과 시드를 확인하고 같은 대진을 중복 실행하지 않는다.
- 고정 검증은 완료 경기를 저장하며 이어간다. 가설과 판정 기준, 시드, 비교 예산은 결과를 보기 전에 정한다. 개선 미입증이나 표본 부족은 그대로 기록하고 검증된 기준을 유지한다.
- 실험 종료 후에는 검증 기록에서 가장 영향이 큰 다음 문제를 골라 실제 재생, 후보 수정, 새 시드 검증으로 이어간다. 진단에 쓴 시드와 독립 검증용 시드는 분리한다.
- 정각 전에는 새 작업을 추가할 시간을 가늠하고 저장 여유를 둔다. 실행 중 작업은 지원되는 정상 중지로 현재 경기의 저장을 기다리고, 체크포인트 경로, 해시, 마지막 완료 및 다음 미실행 위치를 확인한다.
- 원시 경기와 비공개 원장은 승인된 비공개 저장 위치에 둔다. 공개 연구 브랜치에는 재현 코드와 집계, 공개 가능한 근거 및 재개 절차를 기록한다. 사용자 중지 요청이나 승인 범위 변경이 있으면 적용한다.

## 현재 연구

승인 403종 네 패널은 2,176경기로 완료했다. 이어서 드로우 예산, 멀리건·전투 중 카드 평가 분리, 저점 출발 조건부 정책을 서로 다른 시드에서 실행한다. 세 비교는 각 고정 예산을 마친 뒤 한 번씩 판정한다. 연구 프로그램 1.0.1의 배포 이력과 공식 게임은 각자의 검증 기록을 따른다.

[완료한 네 패널](2026-12-11-approved-pool-coverage.md) · [드로우 예산](https://github.com/Sonjuwan/card-duel/blob/codex/ai-draw-target-coverage/docs/research/2026-12-11-draw-search-reserve.md) · [멀리건·카드 사용 분리](https://github.com/Sonjuwan/card-duel/blob/codex/ai-opening-policy-attribution/docs/research/2026-12-11-opening-policy-attribution.md) · [저점 출발 경로](https://github.com/Sonjuwan/card-duel/blob/codex/ai-start-floor-routing/docs/research/2026-12-11-start-floor-routing.md)

## 12-11 01:00 KST 재개

네 패널과 세 후속 비교를 완료했다. 이번 작업 구간에서 완료된 신규 경기는 3,520건이다. 기준 A는 유지한다. 드로우 예산 E는 C와 0.00%p였고, 멀리건만 켠 M은 A 대비 +1.56%p, 저점 한정 L은 A 대비 +1.95%p였다. M과 L의 구간에는 0이 포함됐다.

이어갈 실험은 9직업에서 저점 멀리건만 적용하는 A/Q다. 작업 디렉터리는 `/workspace/scratch/wayrune-ai-nine-class`, 고정 코드 `21ed7bb`, 체크포인트는 `/workspace/scratch/approved-dec10-runs/opening-nine-class-24761539.jsonl`이다. 원장 잠금과 기존 프로세스가 없는 것을 확인하고, 아래 재개 증거에 일치하면 이전 정상 중지용 표식만 치운다. 실험 문서의 명령으로 같은 파일을 열고 576경기가 끝난 뒤 `scripts/summarize-nine-class-transfer.mjs`로 한 번 집계한다. 이미 끝난 경기는 재사용으로 센다. 이후 9직업과 저점의 성적을 확인해 다음 후보를 정한다.

[드로우 E 결과](https://github.com/Sonjuwan/card-duel/blob/3be0d58eba84efb765e1efad65c0bd9e2ee124ae/docs/research/2026-12-11-draw-search-reserve.md) · [멀리건 분리 결과](https://github.com/Sonjuwan/card-duel/blob/3e87954aa69960acee65dca78fcf19c968bb81c2/docs/research/2026-12-11-opening-policy-attribution.md) · [저점 L 결과](https://github.com/Sonjuwan/card-duel/blob/66d7e5bb2e6888025475b7c07d8c97f14c8178ed/docs/research/2026-12-11-start-floor-routing.md) · [9직업 Q 실행](https://github.com/Sonjuwan/card-duel/blob/21ed7bbdcde84bba3196c229d2ce0035b6911830/docs/research/2026-12-11-opening-nine-class-transfer.md)

정상 중지와 잠금 해제를 확인했다. 총 576경기 중 182경기가 저장됐다. 마지막은 시드 `1869722257`·좌석 0·정책 A이며, 다음은 시드 `1869722257`·좌석 1·정책 A이다. 원장 SHA-256은 `ddcfad414b0bb98da6e982f408a27cbfdcef0c934133dbde4e408c4560920dc2`, 계획 해시는 `601a3461fdcda47dba24241c1ccac0c86bcd4a8a4e65e084be335f05ba6cdb5f`다. 다음 회차는 현재 원장이 더 진행됐는지 먼저 확인한다.

## 12-11 01시 예약 실행 확인

01:05 KST 확인 시 매시간 예약은 활성 상태였고 다음 예약은 02:00이었다. 01시 실행을 확인할 기록은 없었다. 182경기 원장의 해시와 행 순서가 앞선 저장과 일치했고, 경기 실행 잠금도 없었다. 예약 누락 원인은 확인하지 못했다. 기존 원장을 열어 나머지 경기만 직접 실행했다.

앞으로 동결한 대진을 재개할 때는 아래 실행기로 중복 실행과 실제 착수를 확인한다. 실행기는 원장의 동결 조건을 읽고 활성 잠금이 있으면 기다릴 수 있도록 상태를 반환한다. 실제 실행과 끝난 뒤에 확인한 신규 수·저장 해시를 비공개 디렉터리의 `.dispatch.jsonl`에 남긴다. 다음 정각 45초 전에는 정상 저장을 요청한다. 예약 상태와 실제 경기 진행은 별개로 확인한다.

```sh
node scripts/run-approved-hour-slot.mjs /workspace/scratch/wayrune-ai-nine-class \
  /workspace/scratch/approved-dec10-runs/opening-nine-class-24761539.jsonl
```

### 01시 이후 실제 실행

9직업 A/Q를 182경기에서 재개해 신규 394경기를 마쳤다. 기준 A 대비 표준 승점은 +1.04%p(95% 근사 −1.00~+3.08%p)였다. 승격은 보류했다. 완료 원장에서 중복 없이 0경기로 종료하는 경로를 확인했다.

현재 9직업 후속은 두 가지다. R은 초기 두 턴을 비운 채 세 번째 턴에만 가능한 전개 점수를 줄인다. S는 저비용 하수인을 초기 두 턴에 확보할 확률이 악화되는 교체만 기준 A로 되돌린다. 각 대진은 새 계획 해시와 시드를 사용한다. R은 304경기 정상 저장 후 원장을 다시 열었고 저장된 경기 다음부터 이어졌다.

| 비교 | 청크 이름 | 고정 규모 | 현재 기준 코드 |
| --- | --- | ---: | --- |
| A/Q/R | `opening-early-tempo-28281317.jsonl` | 864경기 | `codex/ai-opening-early-tempo@8adf98d` |
| A/Q/S | `opening-draw-odds-29638163.jsonl` | 864경기 | `codex/ai-opening-draw-odds@f426d21` |

다음 회차에서는 아래 연구 문서와 비공개 원장을 함께 확인한다. 완료된 대진은 새로 실행하지 않는다. 새 후보는 9직업 결과와 같은 손에서 달라진 실제 초반 행동을 대조한 뒤 정한다.

[완료한 Q 비교](https://github.com/Sonjuwan/card-duel/blob/3292400ab0aebfffc2ae51b3c84adf14a3647672/docs/research/2026-12-11-opening-nine-class-transfer.md) · [A/Q/R](https://github.com/Sonjuwan/card-duel/blob/codex/ai-opening-early-tempo/docs/research/2026-12-11-opening-early-tempo.md) · [A/Q/S](https://github.com/Sonjuwan/card-duel/blob/codex/ai-opening-draw-odds/docs/research/2026-12-11-opening-draw-odds.md)

### 12-11 01시 회차의 v0.38.0 패치 이어가기

v0.36.0의 Q, R, S, V 신규 실험을 완료해 A를 유지했다. R의 304경기 정상 중지 및 560경기 이어쓰기를 검증했다. 공식 v0.406.0에서 승인된 D417 전투 변경을 별도 연구 환경으로 만들고, 이전 연구의 역할·정책·가설·장면과 덱을 승계했다. 새 환경의 A 기준선 136경기와 독립 비교는 이전 환경에 합산하지 않는다.

| v0.38.0 계획 | 원장 | 재개 문서 |
| --- | --- | --- |
| A 기준선, 완료 | `d417-patch-baseline-34061801.jsonl` | [기준선과 승계](https://github.com/Sonjuwan/card-duel/blob/codex/ai-d417-patch-continuity/docs/research/2026-12-11-d417-patch-baseline.md) |
| A/B/C/D 예선 | `d417-patch-abc-d-36461093.jsonl` | [네 정책](https://github.com/Sonjuwan/card-duel/blob/codex/ai-d417-patch-continuity/docs/research/2026-12-11-d417-patch-baseline.md#별도-abcd-예선) |
| 9직업 A/Q 이전 검증 | `d417-opening-transfer-38641253.jsonl` | [저점 멀리건](https://github.com/Sonjuwan/card-duel/blob/codex/ai-d417-opening-transfer/docs/research/2026-12-11-d417-opening-transfer.md) |

새 카드 환경은 승인 v0.38.0 카탈로그와 편성 파일 둘 다 명시해 연다. 해시·시드·게임 키가 맞는 기존 체크포인트를 이어간다. 예약 활성과 다음 발생 시각은 설정 상태다. 실제 시작과 저장은 로컬 실행기 기록과 경기 원장으로 확인한다.

### 12-11 02:00 KST 재개 기준

이전 회차 182경기를 재사용해 마무리한 9직업 검증 이후, v0.36.0과 v0.38.0에서 이번 회차 신규 3,954경기의 비교를 모두 실행하고 결과를 저장했다. v0.38.0 네 정책의 같은 CPU 비교와 9직업 A/Q 결과도 완료했다. 기준 A를 유지한다.

현재 대진은 v0.38.0의 네 범위 확대 패널이다. 시드 기점은 41320387, 43390631, 45460489, 47362753이다. 모든 원장에 실제 경기 행이 들어가는 것을 확인했다. 현재 프로세스가 살아 있으면 출력과 잠금을 점검하고, 작업이 멈춘 패널만 같은 환경에서 재개한다. 네 패널 집계는 원장 전체 2,176경기와 각 완료 증거를 확인한 뒤 한 번 수행한다.

[완료한 v0.38.0 네 정책](https://github.com/Sonjuwan/card-duel/blob/3cfefa5fb985cad9cc3e24551edee3d310fd912f/docs/research/2026-12-11-d417-patch-baseline.md) · [완료한 v0.38.0 9직업](https://github.com/Sonjuwan/card-duel/blob/14aa8c56ad8f7d06c6dcb42d745fe249a7299e68/docs/research/2026-12-11-d417-opening-transfer.md) · [현재 네 패널과 실행 명령](2026-12-11-d417-policy-coverage.md)

## 12-11 02시 예약 발동과 후속 작업

02시 예약 발동 기록은 02:03:36 KST다. 02시 회차에서 읽은 D417 네 패널은 01:52 KST까지 2,176경기를 완료했다. 계획·원장 해시와 고유 키를 대조하고 한 번 집계했다. 표준 256묶음과 저점 69묶음으로 어느 후보도 +2%p 초과 하한을 충족하지 못해 A를 유지했다.

정식 v0.407.0의 D421 규칙을 승인 v0.38.0과 동일한 D417 전투 엔진의 별도 연구 정책으로 시험한다. 정식판의 카드와 챔피언은 각 배포 이력을 따른다. R/F 관련 이전 실험을 중복 실행하지 않는다.

| 비교 | 원장 | 고정 경기 수 | 실행 브랜치 |
| --- | --- | ---: | --- |
| 이전 A / D421 P | `d421-end-turn-51629023.jsonl` | 576 | `codex/ai-d421-end-turn-study@2952c1a` |
| 모두 D421을 켠 A/B/C/D | `d421-common-policies-53740691.jsonl` | 1,152 | `codex/ai-d421-end-turn-study@2952c1a` |
| D421 공통 A/C/F, 표준과 미라클 | `d421-draw-target-56281037.jsonl` | 768 | `codex/ai-d421-draw-target-limit@3c4bb80` |

세 원장은 각각의 동결 계획과 잠금을 확인하고 계속 실행한다. 공통 집계기는 `scripts/summarize-d421-study.mjs`이다. 실험이 끝나면 결과와 다르게 선택한 실제 플레이를 확인한 뒤 다음 작업으로 이어간다.

[완료한 D417 네 패널](2026-12-11-d417-policy-coverage.md) · [D421 턴 종료와 공통 기준](https://github.com/Sonjuwan/card-duel/blob/codex/ai-d421-end-turn-study/docs/research/2026-12-11-d421-end-turn-study.md) · [미라클·표준 드로우 대상](https://github.com/Sonjuwan/card-duel/blob/codex/ai-d421-draw-target-limit/docs/research/2026-12-11-d421-draw-target-limit.md)

### 02시 회차의 진단과 이어갈 연구

D421 A/P 576경기와 D421 공통 A/B/C/D 1,152경기를 완료했다. 단독 P−A +0.69%p는 승점 개선 기준을 충족하지 못했다. 공통 D421에서는 A를 유지한다. 조합을 켠 D−A는 −4.17%p였다.

미라클 드로우 대상 제한 예선 768경기도 완료했다. F−C +4.69%p는 사전 +5%p에 못 미쳐 조건부 독립 확인을 시작하지 않았다. F−A는 −0.78%p였다. 임시 마나 후보 G−P는 신규 576경기에서 +0.69%p였고 근사 구간이 0을 포함했다.

현재 새로 실행한 두 계획은 표본 평가와 일반 수순의 점수를 분리한 A/C/F/H 1,024경기(`d421-draw-continuation-69321031.jsonl`, `codex/ai-d421-draw-continuation@d6c4afb))와 턴 종료·드로우 교차 1,152경기(`d421-draw-cross-71502071.jsonl`, `codex/ai-d421-draw-cross@6c88be8))다. 두 대진은 승인 v0.38.0 카탈로그·편성 파일을 명시한 같은 원장에서 이어간다. 완료 파일과 잠금을 대조하고 완료 전에는 점수를 사용해 판정을 바꾸지 않는다.

[공통 D421 결과](https://github.com/Sonjuwan/card-duel/blob/592e9bb/docs/research/2026-12-11-d421-end-turn-study.md) · [드로우 대상 예선](https://github.com/Sonjuwan/card-duel/blob/8afa9cb/docs/research/2026-12-11-d421-draw-target-limit.md) · [임시 마나](https://github.com/Sonjuwan/card-duel/blob/8199281/docs/research/2026-12-11-d421-temporary-mana.md) · [수순 보존](https://github.com/Sonjuwan/card-duel/blob/codex/ai-d421-draw-continuation/docs/research/2026-12-11-d421-draw-continuation.md) · [교차 비교](https://github.com/Sonjuwan/card-duel/blob/codex/ai-d421-draw-cross/docs/research/2026-12-11-d421-draw-cross.md)

### 12-11 03:00 KST 재개 기준

02시 예약은 02:03:36 KST에 실제 발동했다. 이전 회차의 D417 완료 2,176경기는 증거 네 개와 계획·원장 해시를 확인해 한 번 집계했다. 02시 회차에서 D421의 일곱 고정 대진 5,824경기를 신규로 끝냈다. 이 중 노드 비교는 303경기를 정상 저장하고 이어서 신규 273경기를 완료했다. 303경기는 재개에서 다시 읽은 건수이고 합계에 중복으로 더하지 않는다. 공식 v0.407.0의 D421과 승인 v0.38.0 403종을 사용했다. 현 연구 기준 P(D421 적용 A)를 유지한다.

| 완료 대진 | 신규 경기 | 확인한 결과 |
| --- | ---: | --- |
| [종료 A/P](https://github.com/Sonjuwan/card-duel/blob/6536355/docs/research/2026-12-11-d421-end-turn-study.md) | 576 | P−A +0.69%p |
| [D421 공통 A/B/C/D](https://github.com/Sonjuwan/card-duel/blob/6536355/docs/research/2026-12-11-d421-end-turn-study.md) | 1,152 | A 유지 |
| [드로우 대상 제한](https://github.com/Sonjuwan/card-duel/blob/8afa9cb/docs/research/2026-12-11-d421-draw-target-limit.md) | 768 | 미라클 F−C +4.69%p, 사전 +5%p에 미달 |
| [임시 마나](https://github.com/Sonjuwan/card-duel/blob/8199281/docs/research/2026-12-11-d421-temporary-mana.md) | 576 | G−P +0.69%p |
| [드로우 수순 보존](https://github.com/Sonjuwan/card-duel/blob/c21f0b2/docs/research/2026-12-11-d421-draw-continuation.md) | 1,024 | 미라클 H−F −1.56%p |
| [턴 종료·드로우 교차](https://github.com/Sonjuwan/card-duel/blob/670ba6f/docs/research/2026-12-11-d421-draw-cross.md) | 1,152 | 상호작용 +0.35%p, 95% 근사 −0.83~+1.53%p |
| [초반 노드 36·72](https://github.com/Sonjuwan/card-duel/blob/8b980d0/docs/research/2026-12-11-d421-opening-depth.md) | 576 | 표준 +1.04%p, 저점 +7.02%p(p=0.125), CPU +8.31% |

저점에서만 72노드를 적용한 P/Y 후속 비교를 02:49:44 KST에 실제 시작했다. 34개 로컬 비교 계획과 시드가 겹치지 않는 것을 확인했다. 고정 코드 `codex/ai-d421-low-floor-depth@ba9077b`, 시드 기점 `75920891`, 전체 2,304경기다. 동일한 승인 카탈로그·편성 파일을 지정하고 `d421-low-floor-depth-75920891.jsonl`의 잠금과 최근 `.dispatch.jsonl` 기록을 먼저 확인한다. 마지막으로 저장된 다음 경기 키부터 이어간다. 전체 종료 전에는 판정하지 않는다. 저점 최소 180묶음, +5%p 이상, 양측 정확 부호검정 p<0.05, 표준 −2%p 이상, CPU 107% 이하 및 p95 50ms 이하가 고정 조건이다. [동결 대진과 실행 명령](https://github.com/Sonjuwan/card-duel/blob/ba9077b/docs/research/2026-12-11-d421-low-floor-depth.md)

앞선 F의 조건부 독립 검증은 예선 사전 기준에 미달했으므로 대기 계획을 실행하지 않는다. 앞 표의 완료 경기와 원수치는 다시 실행하거나 공개 원격으로 옮기지 않는다.

02:57:46 KST 정상 저장과 독립 검산을 확인했다. 신규 587경기, 재사용 0건, 목표 2,304경기가 고정돼 있다. 마지막 시드·좌석·정책은 `3730921118`·`1`·`Y`, 다음은 `3730921118`·`1`·`P`이다. 다음 경기 키는 `46f9a6b06644550beb32086df4edbe7dcc6813ea8fa5b2bc84a814857dd64ffe`, 원장 SHA-256은 `a40a0c9b55b6b24f397a61cc1bb0bcfc8856bfa3387664a1f6248a53e4c96a54`, 계획 해시는 `dce85a567be87eda9c1d554da77c49821094fd89f9fa6562bff609ebe2dc6127`다. 다음 회차에서 같은 원장으로 재개한다. 성적은 전체 2,304경기 완료 후 확인한다.

저점 분기를 개발 경기 10건에서 재생해 일반 손에서 P, 저점 손에서 W와 행동 및 결과가 일치함을 확인했다. 이 시드는 독립 계획에 포함되지 않는다. Node v24.22.3에서 타입 검사와 엔진·연구 640건, 서버 연구·업데이터 7건을 통과했다. 정식 배포와 Windows 연구 프로그램은 기존 승인 기록을 따른다.

### 03시 회차의 실제 재개와 다음 연구

03시 자동화는 02:58:28 KST에 시작했고 실행기는 시간 경계에 맞춰 03:00:00.792 KST에 587경기를 다시 읽었다. 원장의 1–587번째 행 SHA-256이 직전 체크포인트와 동일했으며 588번째 경기의 시드·좌석·정책·키를 확인했다. `P/Y` 독립 대진은 완료 후 고정된 기준으로 한 번 판정한다.

완료된 D421 대진을 재생해 상대 전장에 턴 시작 정리 효과가 있는 채 하수인을 내는 선택을 확인했다. 공개 효과로 예상 전장을 평가하는 K의 새 시드 1,728경기를 고정했다. 자연 576경기와 노출 통제 1,152경기의 성적을 별도로 판단한다. 테스트 648건과 타입 검사를 통과했고, 432개 시드가 과거 35개 로컬 계획과 겹치지 않는다. [K 실행 코드와 사전 기준](https://github.com/Sonjuwan/card-duel/blob/a5cdc6f/docs/research/2026-12-11-d421-visible-clear.md)

턴 종료 시 소멸하는 공격력을 분리한 J는 이미 완료한 개발 경기에서 관찰한 71건을 근거로 만들었다. 새 432묶음은 과거 36개 계획과 겹치지 않으며 시드 기점은 `80640139`다. K와 결합하기 전에 J 단독 차이를 확인하는 별도 계획이다. [J 실행 코드와 사전 기준](https://github.com/Sonjuwan/card-duel/blob/4ebb0e2/docs/research/2026-12-11-d421-temporary-attack-value.md)

03:25:36 KST에 P/Y를 2,304경기로 완료했다. 이번 회차 신규 1,717경기와 재사용 587경기, 완료 해시 `62e91b524cb9c04ea0375b3a0c116ec0d4c5921b0ed578e1db39a9351468ab2e`를 확인했다. 표준 +0.26%p, 저점 +1.12%p였고 저점 178묶음·p=0.804로 사전 조건을 충족하지 못했다. P를 유지한다. [완료한 P/Y](https://github.com/Sonjuwan/card-duel/blob/ed1aac3/docs/research/2026-12-11-d421-low-floor-depth.md)

개발 대진 두 개의 P 결과 576건을 기준으로 재사용하고 같은 설정에서 K 576경기를 새로 실행했다. 개발용 288묶음에서 K−P +1.74%p였고 첫 선택은 121좌석에서 달라졌다. 별도 독립 K 대진은 03:25:47 KST에 실제로 시작했다. 시드 기점 `78110933`, 동결 계획 `fe6294db112c0818dcb2cebe47f66ebb14be065b9d0deaee51ffc5990f934728`, 코드 `codex/ai-d421-visible-clear@f1c39e3`, 목표 1,728경기다. `d421-visible-clear-78110933.jsonl`의 잠금과 `.dispatch.jsonl`을 읽고 분리한 두 대진을 완주한 뒤 판정한다. [K 실행 명령과 개발·독립 계획](https://github.com/Sonjuwan/card-duel/blob/f1c39e3/docs/research/2026-12-11-d421-visible-clear.md)

### 12-11 04:00 KST 재개 기준

K 독립 대진은 03:47:53 KST에 신규 1,728경기, 재사용 0건으로 완료했다. K−P는 자연 +0.69%p(95% 근사 −1.86~+3.25%p), 통제 +11.89%p(+7.98~+15.81%p), 통제의 같은 CPU +11.67%p였다. 통제 조건에서 사전 기준을 충족한 K는 자연 노출 독립 검증 후보로 보존했다. 완료 해시는 `18fcc32a48725ab8140151f0885a8b5f6f598329a45ae34b773b9505d54cde78`이다. [K 완료 결과와 재생](https://github.com/Sonjuwan/card-duel/blob/dbb7379/docs/research/2026-12-11-d421-visible-clear.md)

J 독립 대진을 03:47:54 KST에 실제 시작했다. 고정 코드 `codex/ai-d421-temporary-attack-value@4ebb0e2`, 시드 기점 `80640139`, 계획 `5bbcd3b464a9d6a0a2c68ba2971b059be8b50f2c9debd4ac840834a8243d4c07`, 원장 `d421-temporary-attack-value-80640139.jsonl`, 목표 1,728경기다. 승인 카탈로그 및 편성 파일을 명시하고 가장 최근에 확인한 정상 저장 지점부터 이어간다. 같은 원장에 다른 환경을 이어 쓰지 않는다. [J 실행 명령과 판단 기준](https://github.com/Sonjuwan/card-duel/blob/4ebb0e2/docs/research/2026-12-11-d421-temporary-attack-value.md)

K의 자연 노출 확인은 기점 `83403011`, `85503001`, `87602303`, `89502311`의 새 고정 계획이다. 총 9,216경기를 실행하고 네 원장을 완료한 뒤 한 번 집계한다. 이전 37개 계획과 겹치지 않는 2,304개의 새 시드 쌍, 실전과 동일하게 자연 노출을 쓰는 선후공 조건, 예상 노출 표본 및 통계·CPU 기준을 고정했다. 이 네 패널에 기록된 실제 경기 수는 아직 0이다. J를 이어간 뒤 독립 검증을 진행한다. [자연 노출 사전 기준](https://github.com/Sonjuwan/card-duel/blob/3244ad7/docs/research/2026-12-11-d421-natural-clear-confirmation.md)

03:56:56 KST에 J 대진 669/1,728경기를 정상 저장했다. 이번 실행 모두 신규였고 CPU 371.39초였다. 완결 묶음 167개와 마지막 완결 시드 `989780738`, 진행 중인 묶음 1경기를 확인했다. 마지막 기록 시드·좌석·정책은 `3644216499`·`0`·`J`, 다음은 `3644216499`·`0`·`P`이다. 다음 경기 키 `fc57fe763c381c977df450f5b0b6080d40ae33a1a9788cd255ad5808a34f2ce6`, 원장 SHA-256 `06ed485ffe5b0a8d9e8fc7fabef9f780cb7c8ca8b5c282e1364b1680eb7803e0`, 카드 `9ac2b09a75ba42416caaf838a5027340db7f1bb8c68727cd7e36b35a2b39423c`, 규칙 `7132af5959543b43958ad21295625c3b0ff1632355b8105b10324c1254c8082c`, 정책 `ca03972e69fff62a805999a4b92907be23499a9c4bd96c6a1db947516c78aeef`를 검산했다. 두 잠금이 해제됐고 다음 회차에서 670번째부터 이어간다. J 승점은 전체 대진 완료 후 한 번 판정한다.

03시 회차에서 독립 비교를 신규 4,114경기 실행했다. Y에서 이전에 저장한 587경기는 재사용했다. 별도 K 개발 비교의 신규 576경기와 재사용 576경기는 독립 비교 합계에 포함하지 않는다. K와 J의 연구 옵션을 끈 기본 순위는 정식 D421 소스 `816feb9`의 레벨 1·15·25에서 각각 528건 일치했다.

### 04시 회차 실제 재개와 추가 연구

04:00:01 KST에 J 원장 669경기를 읽고 670번째부터 실행했다. 재개 전 SHA-256과 670번째 경기의 실제 시드·좌석·정책·키가 직전 저장과 일치했다. 정식 v0.407.0, 연구 승인 v0.38.0 403종, 기존 연구 프로그램 1.0.1을 확인했다.

완료한 전장 정리 비교에서 승점이 떨어진 39경기의 최초 분기를 재생했다. 최대 세 공격으로 공개된 정리 하수인을 제거하는 수순이 있었던 분기는 1건이었다. 당시의 직접 행동과 턴 전환을 결정적으로 재현할 수 있었던 36경기에서는 양쪽이 정리 과정에서 얻는 자체 손패나 영웅 생존 수치에 차이가 없었다. 당장 두 평가를 조정할 근거로 삼지 않았다.

공개 연속 공격에 대한 X 독립 선별을 별도 준비했다. 기존 개발 재생에서 미리 방어할 수 있었던 패배 사례 21석을 후보로 다시 실행해 최초 판단 변경 14석과 승점 개선 6석을 확인했다. 완료 시드와 겹치지 않는 기점 `91603169`, 432묶음과 1,728경기를 고정했다. J 뒤 K의 자연 노출 네 패널을 모두 확인한 다음 실제 실행한다. [X 코드와 사전 기준](https://github.com/Sonjuwan/card-duel/blob/897bc6b/docs/research/2026-12-11-d421-visible-reply-defense.md)

04시 자동화 호출은 03:57:35 KST였다. 실행기는 정각까지 원장을 확인하고 04:00:01 KST에 재개했다. J는 04:19:08 KST에 신규 1,059경기와 재사용 669경기로 1,728경기 완료를 확인했다. 표준 +0.12%p(95% 근사 −0.64~+0.87%p), 저점 −0.70%p로 사전 기준에 미달해 P를 유지한다. 원장 SHA-256은 `783b41bd4921aec322a3fb9328da4b4401f19dc1d165b1f414cd97fcc3d0dfb8`다. [J 완료 결과와 재생](https://github.com/Sonjuwan/card-duel/blob/522d9f0/docs/research/2026-12-11-d421-temporary-attack-value.md)

K 자연 노출 기점 `83403011`, `85503001`, `87602303`, `89502311`를 04:19:10 KST에 모두 실제 시작했다. 각각 코드 `3244ad7`과 승인 카탈로그·편성으로 잠금과 경기 생성을 확인했다. 패널 별도 성적이나 통합 승점은 네 패널이 끝나기 전에 판정하지 않는다. 다음 우선순위 X의 동결 코드와 계획은 `8aa0b0f` 및 계획 SHA-256 `bf8ae76387e03c31335c9557077fa419c859671289bc2c0d6826150c04a82f54`다. Node v24.22.3의 타입 검사, 엔진·연구 및 업데이터 649건, 기능을 끈 정식 D421 첫 순위 비교 528건이 통과했다. [X 독립 선별](https://github.com/Sonjuwan/card-duel/blob/8aa0b0f/docs/research/2026-12-11-d421-visible-reply-defense.md)

### 12-11 05:00 KST 재개 기준

K 자연 노출 네 패널에서 7,926/9,216경기를 이번 회차에 새로 저장했다. 네 파일의 키·해시·묶음과 잠금 해제 여부를 검산했다. 완료한 패널은 제외하고 이어서 기록한다. 네 패널이 끝날 때 통합 결과를 한 번 판정한다.

| 기점 | 확인 기록 | 저장 경기 | 완결 묶음·마지막 시드 | 다음 시드·좌석·정책과 경기 키 | 원장 SHA-256 |
| --- | --- | ---: | --- | --- | --- |
| `83403011` | 04:56:56 KST 정상 저장 | 2,058/2,304 | 514 · `2958751333` | `1318219798` · `1` · `K` · `79fac4fe92fb688a6a49d545027ae7f5b9fe13e8c9e3aa2fdfd87562279ccd9a` | `9ac004299d109f7781387a6b0cd5e39808d90bebe27e5397492d8b34217dd18e` |
| `85503001` | 04:56:56 KST 정상 저장 | 2,028/2,304 | 507 · `1559670180` | `4214105941` · `0` · `K` · `3518208a13b211d68aecc40e9a675175d47484699ce95c8c8bdf4f391cc6e0c5` | `6326118ac9a7e805b068e941b317f0f184c49ea891ec848426e72a224a160f51` |
| `87602303` | 04:56:56 KST 정상 저장 | 1,827/2,304 | 456 · `3624499143` | `1983967608` · `1` · `P` · `a73a36460f0d4d4305d5b9c51f0b2ddda58ea961066d1fb98011ba51befee189` | `66f4f61cde6fd625c5c87f4823b8e76beeaac708413eacd8f4d4c6893de95cf7` |
| `89502311` | 04:56:56 KST 정상 저장 | 2,013/2,304 | 503 · `3830828334` | `2190296799` · `0` · `P` · `eb912dccd1f1b5da427d72fdab3b4308d6dd6f04834d79e80eac56ed97883af7` | `c2a2f903b75854410a4b6705741efb320690be238353198afd9b9ea5fc75da2c` |

K 네 패널은 코드 `3244ad7`, 카드 `9ac2b09a75ba42416caaf838a5027340db7f1bb8c68727cd7e36b35a2b39423c`, 규칙 `7132af5959543b43958ad21295625c3b0ff1632355b8105b10324c1254c8082c`, 정책 `68e1a94f13fc0121f454b91de4d5f0220721ad05d0f76db3e162315a01d5be36`를 공통으로 썼다. 계획 해시는 `83403011` `3adeb4ed02101b99e223f8225f6840720c62b7780ccccbdb6ae026488ef1f567`, `85503001` `3ac0af3bdfa4f9e64d4f95c424243e6f548cf82de938a0ffcee31e7bc3f6be1b`, `87602303` `b7420e45dec741cf1a85cc45c48669e6d6aa8160cab2e26252177fb60eba44d1`, `89502311` `9258f3f6319f0d50627fdc750e6af309b340f91ef27e19960eb2fa73145e527a`. 네 실행의 신규 경기 CPU 합계는 6,038.77초다. J를 포함한 이번 회차 독립 비교 신규 경기는 8,985경기다. J에서 읽은 이전 경기 669건은 신규에 포함하지 않는다.

X 원장은 0경기다. K 네 패널을 완료하고 검산한 뒤 동결 코드 `8aa0b0f` 및 기점 `91603169`로 처음 실행한다. [X 사전 조건](https://github.com/Sonjuwan/card-duel/blob/8aa0b0f/docs/research/2026-12-11-d421-visible-reply-defense.md)

### 05시 회차 실제 재개와 K 검증 완료

05시 자동화는 05:04:41 KST에 발동했다. 네 패널 원장 해시를 대조한 뒤 05:05:16 KST에 7,926경기에서 실제 재개했다. 네 패널의 첫 신규 경기 키가 직전 재개 기록과 일치했다. 05:13:33 KST에 신규 1,290경기와 앞서 저장한 7,926경기를 합해 9,216경기를 완료했다. 네 완료 파일의 순서·게임 키·해시·잠금 해제를 검산하고 집계했다.

K−P는 실제 노출 919묶음 +10.50%p(95% 근사 +7.72~+13.28%p), 전체 2,304묶음 +2.60%p(+1.90~+3.31%p), 동일 CPU 전체 +2.62%p였다. 미노출 3,402좌석에서는 행동과 승점이 같았다. CPU +0.59%와 p95 24.88ms로 조건을 충족해 K를 연구 후보로 보존한다. [완료 검증, 해시, 재생](https://github.com/Sonjuwan/card-duel/blob/89683f7/docs/research/2026-12-11-d421-natural-clear-confirmation.md)

공개 연속 공격 방어 X는 05:13:35 KST에 원장 0경기에서 실제 시작했다. 고정 코드 `8aa0b0f`, 시드 기점 `91603169`, 독립 1,728경기다. 활성 잠금과 신규 경기 행을 확인했다. [X 실행과 사전 기준](https://github.com/Sonjuwan/card-duel/blob/8aa0b0f/docs/research/2026-12-11-d421-visible-reply-defense.md)

공개 피해 영웅 능력을 X의 응답에 추가하는 단일 행동 재생은 개발 114경기·398개 후보 장면에서 탐색했다. 기존 공격만으로는 찾지 못한 답 7개가 있었고 확정적으로 안전한 대안이 있었던 한 경기에서도 승점이 같았다. 별도 독립 대진을 시작할 근거는 확보하지 못했다.

05:21:30 KST에 후속 후보 N의 별도 독립 3,456경기를 실제 시작했다. 기준 K와 후보 N을 같은 36노드·승인 v0.38.0 403종·상대 D421 A·덱과 선후공으로 비교한다. 원장은 `d421-clear-fallback-93704051.jsonl`, 고정 코드는 `codex/ai-d421-clear-fallback@b90d588`, 기점 `93704051`, 계획 해시는 `ba81180b61180a6de3352ff4520ff5e2bfe9a18cd28adc61e61d03a70f49de98`다. 42개 기존 계획과 시드 겹침이 없으며 Node 24 타입 검사, 엔진·연구·업데이터 649건, 정식 순위 일치 528건을 확인했다. X와 N은 별도 계획과 원장에서 진행한다. [N 개발 재생과 사전 기준](https://github.com/Sonjuwan/card-duel/blob/b90d588/docs/research/2026-12-11-d421-clear-fallback.md)

05:32:59.853 KST에 전장 정리 전에 강화와 공격을 검토하는 T의 별도 독립 3,456경기를 실제 시작했다. 완료 대진 111좌석에서 K가 놓친 공개 두 행동을 14좌석에서 찾았고, 그 수순을 강제한 진단에서 승점 상승 9좌석·하락 0좌석이었다. 36노드 안에서 이를 먼저 평가하는 T의 개발 재생은 선택 변경 10좌석, 상승 6좌석·하락 0좌석이었다. 원장은 `d421-clear-setup-95804333.jsonl`, 고정 코드는 `codex/ai-d421-clear-setup@8edfc33`, 기점 `95804333`, 계획 해시는 `ef4c1e81c050702df882d48adc544c0ad9f6c00bc29003430cc690a6635251af`다. N과의 시드 충돌을 포함한 43개 기존 계획을 검산했다. Node 24 타입 검사, 엔진·연구·업데이터 649건, 정식 순위 일치 528건을 확인했다. [T 개발 재생과 사전 기준](https://github.com/Sonjuwan/card-duel/blob/8edfc33/docs/research/2026-12-11-d421-clear-setup.md)

공개 연속 공격 방어 X의 독립 대진은 05:43:59.645 KST에 신규 1,728경기로 완료했다. 종료 키, 원장 해시와 잠금 해제를 검산하고 한 번 집계했다. 전체 +0.46%p(95% 근사 −0.09~+1.02%p, p=0.219)로 사전 기준에 미달했다. X 승격은 보류한다. 실제 재생에서 공개 공격을 막아 승리한 사례와, 방어를 먼저 하면서 같은 턴 승리 수순을 놓친 사례를 모두 확인했다. [X 완료 결과와 재생](https://github.com/Sonjuwan/card-duel/blob/978e2e3/docs/research/2026-12-11-d421-visible-reply-defense.md)

N·T 대진을 이어서 진행하는 동안 K의 기준 순위를 두 코드에서 검산했다. 재생 16경기에서 393개 위치의 각 전체 순위가 원래 K와 일치했다. 그중 54개는 공개 정리 효과가 보인 위치였다. 별도 모의 장면에서 효과가 같은 다른 ID의 카드가 같은 대응을 냈고, T는 정리 하수인의 생명력을 올려 강화 후 공격으로 제거할 수 없게 하면 그 수순을 골라 올리지 않았다. 이 확인은 공식 카드 데이터 변경 없이 진행했다.

X에서 행동이 달랐던 36좌석 전부를 확인했다. 기준이 같은 턴에 이긴 4좌석 중 3좌석은 공개 현재 상태로 최대 네 번의 기존 판단을 그대로 재생해 승리를 확인할 수 있었다. 그중 X가 패배한 한 사례에서 이전 승리 수순을 확인했다. 평가를 요청한 장면의 추가 판단 지연 p95는 36.11ms로, 이 판단을 추가한 정책의 성적과 지연은 미검증이다. [X 후속 재생](https://github.com/Sonjuwan/card-duel/blob/f948a78/docs/research/2026-12-11-d421-visible-reply-defense.md#독립-대진-완료)

### 12-11 06:00 KST 재개 기준

05시 회차의 독립 비교는 신규 7,045경기였다. 이전에 저장한 7,926경기는 재사용으로 확인했다. 전장 정리 K 자연 검증의 9,216경기는 완료했다. 아래 저장 및 완료 파일의 실제 실행 기록, 원장 해시와 경기 순서, 잠금 해제를 검산했다.

| 대진·코드 | 실행 시작과 저장/완료 KST | 저장 경기 | 완결 묶음·마지막 완결 시드 | 다음 경기 | 신규 경기 CPU |
| --- | --- | ---: | --- | --- | ---: |
| X `8aa0b0f` | 05:13:35 → 05:43:59 | 1,728/1,728 | 432 · `51583889` | 완료 | 1210.76초 |
| N `b90d588` | 05:21:30 → 05:56:55 | 2,154/3,456 | 538 · `2251001197` | `610469662` · 좌석 1 · N · `44b6d1b2da00afd0c089b68647a5fd4ddad38c02e7a81b32e12074d8c311b46a` | 1465.51초 |
| T `8edfc33` | 05:32:59 → 05:56:56 | 1,873/3,456 | 468 · `1126191937` | `3780627698` · 좌석 0 · T · `4d3f550e009addee869675a64f64fa3de2aa26086c457e8061312fcd140b3452` | 992.87초 |

| 대진 기점 | 원장 SHA-256 | 계획 SHA-256 | 정책 SHA-256 |
| --- | --- | --- | --- |
| X `91603169` | `5fef736dc0f2facb3aa20a28c75069542df8ab21002bd131c02bbdd3ee346f7e` | `bf8ae76387e03c31335c9557077fa419c859671289bc2c0d6826150c04a82f54` | `15ef2c2159c063b23bbb0c191ea1bb73146be408aa918ca2b9f22d972c55d23f` |
| N `93704051` | `43686df604817c642087b7908f8c99aec2c4638f75f7b9893b89370b5a94f824` | `ba81180b61180a6de3352ff4520ff5e2bfe9a18cd28adc61e61d03a70f49de98` | `bc0244895d358a050d647a20b25c04e544cdb922e17608d51ad6bdb7c5586d60` |
| T `95804333` | `3ed09a69f6ee4c81d319e27ca76feadf17c3e3b95cf81bc89b451eb381378321` | `ef4c1e81c050702df882d48adc544c0ad9f6c00bc29003430cc690a6635251af` | `15f6a32e7ae5402f8dd354cd45467a45253d472b93949cae49d5525a078115df` |

승인 카드 해시 `9ac2b09a75ba42416caaf838a5027340db7f1bb8c68727cd7e36b35a2b39423c`, 규칙 해시 `7132af5959543b43958ad21295625c3b0ff1632355b8105b10324c1254c8082c`다. 미완료 원장은 승인 v0.38.0 카탈로그와 편성 파일을 명시해 같은 체크아웃에서 다음 키부터 시작한다. 양쪽 잠금과 진행 중 프로세스는 먼저 확인한다. 고정 독립 기준 판정은 각 원장이 완료된 뒤 한 번 한다.

### 12-11 06시 회차 실제 재개

06시 예약 발동 기록은 05:58:46.790 KST다. 지정한 시간 경계를 지켜 06:00:00.515 KST에 N 2,154경기, 06:00:00.525 KST에 T 1,873경기에서 각각 재개했다. 저장 해시, 고정 체크아웃과 승인 403종 경로, 양쪽 잠금, 첫 신규 경기의 시드·좌석·정책·키를 확인했다.

이전 K 자연 검증에서 전설 연구 덱 상대 576묶음의 목록과 경기 행을 대조했다. 정리 하수인이 든 목록과 실제 노출이 각각 0이었다. 두 전설 카드를 유지하고 승인된 파멸의 예언자 두 장을 정상 셔플하는 변형을 만들어 개발 72경기에서 27/36묶음과 40/72좌석의 실제 노출을 확인했다. 고정 독립 `pkl`은 기점 `98104631`, 1,728경기, 코드 `8c6bcf4`, 계획 `ddd805cf142b3a575fa6dbdc27b8d32ce77328911c6151bdd8fead7940ad0e45`다. N 또는 T의 독립 판정 뒤 실제 실행한다. [별도 검증 조건](https://github.com/Sonjuwan/card-duel/blob/8c6bcf4/docs/research/2026-12-11-d421-legendary-clear-transfer.md)

별도의 마무리 진단에서 완료한 K의 128좌석을 재생했다. 첫 24턴의 턴 종료 1,099장면 중 양쪽 비밀이 없고 상대 생명력과 방어도 합계가 10 이하인 90장면에서 공개 정보로 최대 세 행동을 검산했다. 기존 턴 종료를 승리로 바꿀 수순은 찾지 못했다. 이 진단 결과는 별도 독립 대진의 실행 근거로 삼지 않았다.

N은 06:18:11.104 KST에 기존 2,154경기와 이번 신규 1,302경기로 3,456경기를 완료했다. 해시와 완결 시드 864개, 마지막 키 및 잠금 해제를 검산했다. 노출 354묶음 N−K는 0.00%p(95% 근사 −2.07~+2.07%p), 전체 및 같은 CPU 차이는 0.00%p였다. 노출 459좌석 중 107좌석이 바뀌어 상승 10·동일 87·하락 10이었다. 사전 개선 기준에 미달해 기준 K를 유지한다. [N 검증과 실제 재생](https://github.com/Sonjuwan/card-duel/blob/1226869/docs/research/2026-12-11-d421-clear-fallback.md)

전설 연구 덱 변형 검증은 06:18:12.745 KST에 첫 경기부터 실제 시작했다. 고정 코드 `8c6bcf4`와 승인 카탈로그·편성을 사용했고 첫 경기 키와 잠금·경기 생성이 일치했다. 자기 탐색만 72노드로 늘린 별도 개발 재생 144좌석은 공개 정리와 넓은 선택지 62건에서 변경 13좌석·상승 1좌석·하락 0좌석이었다. 별도 후보로 채택할 실증은 확보하지 못했다.

초반 72노드를 쓰는 고정 상대 W에 대한 K 전이 비교는 다른 기점 `100503709`, 1,728경기, 코드 `8964f65`, 계획 `c3ecfacb6c8e77eb421a80ae68aa67c8b12272660fcfd95ff7a3e069e4ccabe2`로 사전 고정했다. 자기 정책 P/K와 마나·전투 규칙·덱·예산은 두 상대 조건에서 동일하게 둔다. T까지 완료한 뒤 상대 W 비교를 실제 시작한다. [W 상대 사전 기준](https://github.com/Sonjuwan/card-duel/blob/8964f65/docs/research/2026-12-11-d421-depth-opponent-transfer.md)
