# T032 · 통합 후보 이후의 초반 연구

최신 통합 기획 `deb0add`의 D106·D222·D272를 기준으로, 앞서 검증한
통합 후보를 새 대조군으로 둔다. Node v24.22.3, 카드 v0.32.0, 엔진
`t032-v2:8f39ae1`과 첨부 ZIP에서 복원한 원장 사본을 사용한다.
9직업의 순환 상대에 양쪽 네 덱 유형을 교차하고 묶음마다 동일한
정책·덱의 상대를 두 자리에서 실행한다. 연구 후보와 대조군은
빠른 가상 상태 복사, 자기 첫 10턴·96노드·4행동, 덱 유형별 시작 손패와
공개 반격 설정을 공통 출발점으로 사용한다. [이전 종합 검증](T032-STRENGTH-FOLLOWUP.md#종합-독립-검증-결과)

큰 개선의 판정 기준은 검증 전에 고정한 독립 승점 구간 하한 **+5%p
초과**다. 대조군과 동일한 탐색 예산을 쓰는 알고리즘 변경과 탐색
예산 확대 실험을 구분해 CPU를 기록한다. 개발 시드는 독립 검증에
쓰지 않는다.

## 비교기 확인과 첫 개발 실험

양쪽에 동일한 통합 후보를 주고 별도 시드 24묶음, 실제 96경기를
실행했다. 48개 좌석 쌍의 행동열과 모든 묶음의 승점이 일치했다.
이 모드는 실행 조건 확인용이며 개발 우열 판정에 합산하지 않는다.

| 변경 | 신규 경기 | 유효 묶음 | 승점 차이 | 대조군 → 후보 CPU |
|---|---:|---:|---:|---:|
| 96노드 정책 적용을 첫 15턴까지 연장 | 1,152 | 288 | +0.87%p | 139.988 → 144.588초 |
| 첫 10턴을 8분기·176노드로 확대 | 1,152 | 288 | +2.78%p | 141.492 → 184.718초 |
| 공개 공격과 직접 피해 영웅 능력의 다음 턴 마무리를 점검 | 1,152 | 288 | +1.91%p | 150.454 → 156.397초 |
| 해적 예약 하수인의 전장 가치 반영 | 1,152 | 288 | **+7.55%p** | 115.798 → 126.513초 |

탐색 기간을 연장했을 때 행동열은 576개 좌석 쌍 가운데 125쌍에서
달랐다. 이 표본에서 큰 개선의 신호는 약했다. 별도로 처음 10턴의
분기 폭과 탐색량을 4분기·96노드에서 8분기·176노드로 늘리는 모드,
같은 96노드로 후속 행동의 전개와 공격을 교대로 평가하는 모드를
비교한다. 기존 행동 생성 순서는 하수인과 영웅 공격을 먼저 나열해,
공격 대상이 많고 노드가 모자란 턴의 후속 분기에서 카드·영웅 능력
평가가 뒤로 밀린다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/opening-integrated-parity.json" 24 "$ledger" opening-integrated-parity
node apps/cli/adaptive-lab/compare.ts "$private/opening-extended-integrated-screen.json" 288 "$ledger" opening-extended-integrated-screen
node apps/cli/adaptive-lab/compare.ts "$private/opening-wide-integrated-screen.json" 288 "$ledger" opening-wide-integrated-screen
node apps/cli/adaptive-lab/compare.ts "$private/opening-continuation-mix-screen.json" 288 "$ledger" opening-continuation-mix-screen
```

## 해적 예약 하수인과 독립 검증 사전 고정

96경기 진단에서 초반 턴 574회 중 128회에 마나가 남았고 그중
10회에 낼 수 있는 유료 전개 카드가 있었다. 해적 미드레인지 대
성기사 어그로 시드 `1854218082`의 선공 첫 턴에는 빈 전장에서
1마나 2/1 예약 하수인을 낼 수 있었으나 종료했다. 실제 엔진에서
한 턴 뒤 등장할 하수인이 즉시 전장 점수에서는 빠지는 문제였다.

후보는 엔진에서 이번 탐색 중 생성한 하수인 예약 슬롯의 몸체와
공격력과 생명력을 더한다. 내 턴 한 차례 지연마다 0.65를 곱한다.
같은 해적 덱과 상대 성기사의 개발 1,152경기에서 행동열은 576개
좌석 쌍 중 401쌍에서 달랐다. 탐색은 `8bf6d6c`로 실행했다. 덱 유형별
승점 차이는 어그로 +11.11%p, 미드레인지 +11.81%p, 수비 −1.74%p,
빅 +9.03%p다. 양의 효과를 보인 세 덱 유형 전체를 독립 대상으로
고정한다. [실행 코드](https://github.com/Sonjuwan/card-duel/blob/codex/t032-direct-early-research/packages/engine/src/bot.ts)

해적 어그로·미드레인지·빅 × 상대 9직업 × 상대 네 덱 유형의
108조건에 각각 32묶음, 총 **3,456묶음**을 평가한다. 해적은 고정
시드 덱을 쓰고, 같은 경기의 상대 덱은 세 슬롯까지 같은 카드 종류의
비슷한 비용 카드로 합법적으로 교체해 양쪽에 동일하게 준다. 신규 시드
슬롯 `0x90400000`, 알파 `0.05/(12×13)`, 양측 고정 혼합 베팅 신뢰구간
하한 **+5%p 초과**가 판정 기준이다. 개발 표본에서 추정한 묶음 표준
편차는 0.273이며 관측 평균을 +7.5%p까지 낮춰 계산하면 3,456묶음의
예상 하한은 약 +5.4%p다. 판정은 두 실행에서 1,728묶음씩 채운 뒤 한다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/opening-pirate-scheduled-board-holdout.json" 1728 "$ledger" opening-pirate-scheduled-board-holdout
node apps/cli/adaptive-lab/compare.ts "$private/opening-pirate-scheduled-board-holdout.json" 1728 "$ledger" opening-pirate-scheduled-board-holdout
```
