# 드로우 표본 점수와 기존 수순 보존

F의 예선에서 고정 미라클 F−C +4.69%p가 관측됐으나 사전 +5%p 조건에 미달했다. A 대비 −0.78%p였다. F에서 기준 A의 승리가 패배로 바뀐 10건을 같은 전장에서 재생했다. 소모한 노드를 돌려주는 진단으로 기준 선택이 돌아온 경우는 2건에 그쳤다. 표본 평가를 제거하고 노드 차감만 유지하면 F의 선택이 그대로 나온 경우는 3건이었다. 전력 질주와 칼날 부채를 쓰던 기준이 다른 행동을 고른 사례를 확인했다. 일부 회귀는 단순한 노드 부족만으로 설명되지 않는다.

후보 H는 F와 같은 카드 인스턴스별 단일 표본 대상 및 같은 36노드를 쓴다. 표본 이후 한 수를 평가한 점수와, 같은 평가 깊이의 기본 상태 점수의 차이를 계산한다. 표본 점수가 드로우 행동의 일반 탐색 최선 수순을 직접 대체하지 않고, 계산한 차이만 그 수순의 점수에 더한다. 기본 상태에서 후보 후속 수를 평가하는 비용도 동일 노드 한도에 포함한다. 표본·기본 상태 비교에서 서버의 실제 카드 순서나 비공개 카드가 사용되지 않는다.

기점 69321031에서 같은 v0.38.0 승인 403종과 D421 공통 조건으로 A/C/F/H를 비교한다. 표준 64묶음과 미라클 64묶음, 정책 4개와 양 좌석의 총 1,024경기를 고정한다. 주 지표는 미라클 H−F다. 유효 60묶음 이상, 관측 +5%p 이상 및 95% 짝비교 근사 하한 >0을 요구한다. 표준 H−A 하락이 −5%p보다 작으면 추가 검증을 보류한다. 같은 CPU 기준과 H−A를 별도로 보고한다. 예선에서 승격하지 않는다.

```sh
node /workspace/scratch/wayrune-ai-dec10/scripts/run-approved-hour-slot.mjs \
  /workspace/scratch/wayrune-ai-d421-draw-cont \
  /workspace/scratch/approved-dec10-runs/d421-draw-continuation-69321031.jsonl \
  /workspace/scratch/wayrune-ai-d421-draw-cont/data/cards/v0.38.0.json \
  /workspace/scratch/wayrune-ai-d421-draw-cont/data/designs/dec10-base/roster-v0.38.0.json
```
