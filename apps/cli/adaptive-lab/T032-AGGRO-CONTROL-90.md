# T032 어그로 대 수비 덱의 90노드 상대 비교

설계 `a7d2185`의 D106·D222·D272 및 T032 범위에서 공식 게임 v0.388.0의 카드 v0.33.0과 연구 프로토콜 `t032-v2:8f39ae1`을 사용한다. 6노드 상대 수비 덱에서 +10.53%p를 확인한 어그로 정책의 효과가 90노드 상대에게도 유지되는지 예선으로 확인한다. 양쪽은 동일한 덱을 쓰며, 수정 정책에만 공개 전장의 다음 턴 제거 효과 예측 및 현재 턴에 끝나는 공격력과 지속 공격력의 분리 평가를 적용한다.

기존 일곱 어그로 직업과 아홉 수비 상대의 63조건을 각각 세 묶음씩 배정한다. 신규 189묶음, 756경기다. 묶음의 같은 시드와 상대 덱을 사용하고 선후공을 교대한다. 시드 슬롯 `0x90c40000`, 첫 시드 `3145990782`, 마지막 시드 `3963707514`를 앞선 체크포인트와 대조했다. 완료 후 점추정치가 +7%p 이상이며 양측 95% 묶음 표준오차 구간 하한이 +2%p를 넘으면 새 독립 검증을 설계한다.

```sh
private=/workspace/scratch/t032-private
mode=opening-aggro-persistent-v033-control-opponent90-screen
T032_COMPARISON_WORKERS=1 flock -n "$private/$mode.lock" node apps/cli/adaptive-lab/compare.ts "$private/$mode.json" 189 '' "$mode" "$private/wayrune-v0.33.0.json"
```
