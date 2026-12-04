# T032 어그로 대 수비 덱의 90노드 상대 비교

설계 `a7d2185`의 D106·D222·D272 및 T032 범위에서 공식 게임 v0.388.0의 카드 v0.33.0과 연구 프로토콜 `t032-v2:8f39ae1`을 사용한다. 6노드 상대 수비 덱에서 +10.53%p를 확인한 어그로 정책의 효과가 90노드 상대에게도 유지되는지 예선으로 확인한다. 양쪽은 동일한 덱을 쓰며, 수정 정책에만 공개 전장의 다음 턴 제거 효과 예측 및 현재 턴에 끝나는 공격력과 지속 공격력의 분리 평가를 적용한다.

기존 일곱 어그로 직업과 아홉 수비 상대의 63조건을 각각 세 묶음씩 배정한다. 신규 189묶음, 756경기다. 묶음의 같은 시드와 상대 덱을 사용하고 선후공을 교대한다. 시드 슬롯 `0x90c40000`, 첫 시드 `3145990782`, 마지막 시드 `3963707514`를 앞선 체크포인트와 대조했다. 완료 후 점추정치가 +7%p 이상이며 양측 95% 묶음 표준오차 구간 하한이 +2%p를 넘으면 새 독립 검증을 설계한다.

```sh
private=/workspace/scratch/t032-private
mode=opening-aggro-persistent-v033-control-opponent90-screen
T032_COMPARISON_WORKERS=1 flock -n "$private/$mode.lock" node apps/cli/adaptive-lab/compare.ts "$private/$mode.json" 189 '' "$mode" "$private/wayrune-v0.33.0.json"
```

## 예선 결과

실행 코드 `8c90b40`. 신규 756경기, 재사용 0건, 유효 189묶음을 끝냈다. 평균 승점 **+9.79%p**, 묶음 단위 95% 근사 구간 **+5.15~+14.43%p**로 예선 기준을 통과했다. CPU는 대조군 140.815초, 후보 161.907초였다. 378좌석 쌍 중 305쌍의 행동열이 달랐다. 묶음 승점은 −1이 2건, −0.5가 17건, 0이 114건, +0.5가 54건, +1이 2건이었다. 체크포인트 `opening-aggro-persistent-v033-control-opponent90-screen.json`의 SHA-256은 `daacfeb99c79321b8f8417712de162bff76e1a7f190849dcb54cceec8c2f7b4c`다.

시드 `3132651022`의 성기사 어그로 선공 대 전사 수비에서 상대 전장의 파멸의 예언자를 보고 후보는 턴을 끝냈다. 대조군은 멀록 바다사냥꾼을 냈다. 이 좌석에서 승점은 0점에서 1점으로 바뀌었다. 시드 `1492119487`의 성기사 어그로 대 주술사 수비에서는 반대로 선후공 모두 1점에서 0점으로 내렸다. 두 시드의 각 좌석에서 기록된 점수와 행동열 차이를 재현했다.

## 독립 검증 23 사전 고정

예선과 같은 준비 정책, 일곱 어그로 직업과 90노드 수비 덱의 9직업은 유지한다. 조건마다 새 시드 56개씩, 전체 3,528묶음과 신규 14,112경기로 고정한다. 슬롯 `0x90c60000`의 첫 시드는 `2934309502`, 마지막은 `2100533269`이며, 기존 체크포인트에서 읽은 시드와 겹치지 않는다. 두 정책에 묶음마다 같은 상대 변형 덱과 두 좌석을 준다.

양측 고정 혼합 베팅 검정의 알파는 `0.05/(23×24)`다. 전체 신뢰구간 하한이 **+5%p 초과**일 때만 통과한다. 예선 차이의 지지점에 대해 평균을 +8.5%p로 낮춘 모의 표본 2,500개 중 3,528묶음으로 93.16%가 통과했다. 3,024묶음의 계획 검출 비율은 84.00%였다. 개발 분포에 따른 예산 추정치다. 각각 1,764묶음씩 완료하고 첫 실행에서는 저장 건수와 무효 경기 여부만 확인한다.

```sh
private=/workspace/scratch/t032-private
mode=opening-aggro-persistent-v033-control-opponent90-holdout
T032_COMPARISON_WORKERS=2 flock -n "$private/$mode.lock" node apps/cli/adaptive-lab/compare.ts "$private/$mode.json" 1764 '' "$mode" "$private/wayrune-v0.33.0.json"
T032_COMPARISON_WORKERS=4 flock -n "$private/$mode.lock" node apps/cli/adaptive-lab/compare.ts "$private/$mode.json" 1764 '' "$mode" "$private/wayrune-v0.33.0.json"
```
