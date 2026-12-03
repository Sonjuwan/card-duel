# T032 · 초반 하수인 결정의 실제 대진 재생

공식 기획 `58a0894`의 D106·D222·D272, 연구 출발점 `ccb653f`.
활성 카드 v0.32.0, 엔진 프로토콜 `t032-v2:8f39ae1`, 대조군과
후보는 원장의 상성별 선두 모델과 6노드 예산을 사용한다.
상대 덱 유형을 더 잘 분류해도 승점이 오르지 않은 앞선 결과를
이어받아, 실제 선택 한 건을 바꾼 대진 결과로 규칙을 선정한다.

- 9직업·양쪽 네 덱 전략의 순환 상대 144조건. 각 시드의 두 좌석을
  평가하고, 자리마다 대조·후보의 덱과 상대 정책을 동일하게 유지한다.
- 2~4턴의 첫 해당 결정에서만 다른 하수인을 내거나, 보유하거나,
  기존 종료 대신 하수인을 낸다. 현재 순위에 있는 행동만 대안으로
  쓴다. 변경 결과는 실제 엔진이 적용한 경우에만 기록한다.
  변경이 적용되지 않은 자리는 대조군과 같은 실행 결과를 재사용한다.
- 학습 576묶음의 규칙 범위는 결정 유형×양쪽 전장 능력치 차이를
  기준으로 잡고, 전략별 하위 조건도 검토한다. 적용 24건 이상,
  변화 총합 +2.5승점 이상, 적용 내 평균 +4%p 이상 중에서
  작은 표본을 감쇠한 총승점 기준으로 규칙 하나를 동결한다.
- 새 개발 시드 576묶음에서 그 규칙이 적용된 결과만 추려 확인한다.
  개발 적용 24건 이상과 총승점 양수를 충족해야 새 독립 1,152묶음으로
  넘어간다. 독립 95% 구간 하한 +2%p 초과만 채택 근거로 쓴다.
  각 단계는 서로 다른 시드 범위를 사용한다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/rollout-train.json" 576 "$ledger" rollout-train
node apps/cli/adaptive-lab/compare.ts "$private/rollout-development.json" 576 "$ledger" rollout-development
node apps/cli/adaptive-lab/opening-rollout-analysis.ts fit "$private/rollout-train.json" "$private/rollout-rule.json"
node apps/cli/adaptive-lab/opening-rollout-analysis.ts review "$private/rollout-train.json" "$private/rollout-rule.json" "$private/rollout-development.json"
node apps/cli/adaptive-lab/compare.ts "$private/rollout-holdout.json" 1152 "$ledger" rollout-holdout "$private/rollout-rule.json"
```

공개 상태에 관한 관측과 원장, 비교 체크포인트는 로컬에 보존한다.

## 동결 규칙과 다음 후보

학습 비교는 유효 576묶음, 신규 2,256경기, 재사용 48건이었다.
모든 대안 적용의 평균은 −8.59%p였다. 적용 1,104건에서 다른
하수인 선택 555건의 순승점은 −32.5점, 기존 전개 대신 보유한
542건은 −67.5점, 종료 대신 전개한 7건은 +1점이었다.

동결한 규칙은 전장 능력치가 뒤진 수비 덱의 다른 하수인 선택이다.
학습에서 적용 67건, 승점 상승 8건·하락 5건, 총 +3점이었다.
새 개발 시드 576묶음은 신규 2,269경기, 재사용 35건이었다.
동결 규칙의 적용 61건 중 7건 상승·9건 하락, 총 −2점으로
개발 통과 기준에 미달했다. 이 규칙의 채택 검증은 실행하지 않는다.

이 두 표본의 사후 대조에서, 기본 비용이 같거나 낮고 기본 공격력과
생명력 합이 더 큰 하수인으로 바꾼 경우는 학습 12건과 개발 13건에서
각각 순승점 +2점이었다. 이 관측을 별도 후보로 동결한다. 새
시드에서 수비 덱 36조건의 유효 1,152묶음을 평가한다. 양쪽의
대진, 6노드, 카드와 엔진은 동일하다. 기본 비용 비교에 손패
할인이 반영되지 않으며, 후보 행동은 이미 엔진의 순위에 있는
합법적인 행동만 쓴다. 비교 결과는 수비 덱 범위로 제한한다.
채택 기준은 독립 95% 구간 하한 +2%p 초과를 유지한다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/rollout-control-body-holdout.json" 576 "$ledger" rollout-control-body-holdout
node apps/cli/adaptive-lab/compare.ts "$private/rollout-control-body-holdout.json" 576 "$ledger" rollout-control-body-holdout
```

수비 덱 첫 결정 후보의 새 독립 검증은 유효 1,152묶음, 신규
2,375경기, 재사용 2,233건, CPU 372.883초였다. 동작 변경
71건에서 12건 상승·6건 하락·53건 동일, 전체 +0.26%p,
95% 구간 −7.74~+8.26%p로 채택하지 않았다.

두 번째 후보는 같은 공개 조건과 비용·능력치 기준을 유지하고,
2~4턴 내 첫 번째 적격 행동에서 조건이 맞지 않아도 다음 결정을
살펴본다. 최초로 조건에 맞을 때만 경기당 한 번 변경한다.
첫 후보 시드를 다시 사용하지 않는다. 전체 승점과 적용 횟수를
함께 비교하며, 전체 승점 채택 기준은 유지한다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/rollout-control-body-later-holdout.json" 576 "$ledger" rollout-control-body-later-holdout
node apps/cli/adaptive-lab/compare.ts "$private/rollout-control-body-later-holdout.json" 576 "$ledger" rollout-control-body-later-holdout
```

## 독립 결과 및 검증

| 수비 덱 규칙 | 유효 묶음 | 신규 경기 | 재사용 | 적용 | 적용 상승/하락 | 전체 승점 차이 | 95% 구간 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 첫 하수인 결정에서만 조건 확인 | 1,152 | 2,375 | 2,233 | 71 | 12/6 | +0.26%p | −7.74~+8.26%p |
| 조건이 처음 맞을 때까지 대기 | 1,152 | 2,424 | 2,184 | 120 | 13/10 | +0.13%p | −7.87~+8.13%p |

기다리는 규칙은 적용 좌석을 71건에서 120건으로 늘렸지만,
표본에서의 전체 효과 크기는 더 작았다. 사전 채택 기준을 통과한
후보는 없었다. 전장 능력치 합과 카드 기본 비용만으로 교환 가치나
소환 효과를 종합 평가할 수 없는 제한이 있다.

이번 네 비교에서 유효 3,456묶음, 신규 9,324경기, 재사용
4,500건을 기록했다. 모든 새 시드는 이전 로컬 비교 및 각 단계와
겹치지 않았다. Node 24 타입 검사, 기존 엔진·덱·연구 테스트
21건, 신규 재생 테스트 3건 및 공식 기획의 카드·작업·승인 참조
검사를 통과했다. 카드 데이터와 게임 엔진은 출발점 대비 동일하다.
비공개 원장과 `rollout-*.json` 체크포인트는
`/workspace/scratch/t032-private/`에 보존했다.
