# 초반 노드 예산 증가의 효과와 비용

초반 선택지에 따라 노드를 배분한 v0.36.0의 A/V 연구에서 선택지 16개 이상인 7장면 중 4개가 36노드와 72노드에서 달랐다. 정식 D421의 같은 정책에서 노드를 늘리는 것이 실제 승점에 영향을 주는지 따로 측정한다. 이 비교는 예산의 제어 실험이다. 같은 계산량의 정책 개선으로 보고하지 않는다.

D421을 적용한 기준 P는 36노드다. W는 첫 일곱 라운드의 전투 결정에만 72노드를 쓰고 그 외에는 P와 같다. 멀리건, 가중치, 상대, 덱, 제한 턴과 연구 엔진은 유지한다. 시드 기점 73610763, 16상성 × 9직업 × 양 좌석 × P/W 총 576경기다. 표준 승점 차이, 95% 짝비교 근사 구간, 초반 선택 차이, 실제 CPU와 같은 CPU 한도의 성적을 별도로 보고한다. 유효 140묶음, 관측 +2%p 이상과 근사 하한 >0이면 더 많은 노드의 효과를 후속 정책 설계에 활용한다. 이 진단으로 승격하지 않는다.

```sh
node /workspace/scratch/wayrune-ai-dec10/scripts/run-approved-hour-slot.mjs \
  /workspace/scratch/wayrune-ai-d421-opening-depth \
  /workspace/scratch/approved-dec10-runs/d421-opening-depth-73610763.jsonl \
  /workspace/scratch/wayrune-ai-d421-opening-depth/data/cards/v0.38.0.json \
  /workspace/scratch/wayrune-ai-d421-opening-depth/data/designs/dec10-base/roster-v0.38.0.json
```
