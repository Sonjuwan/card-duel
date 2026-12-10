# 멀리건 전 저점에만 초반 탐색을 확대하는 대진

균일 72노드 W의 표준 차이는 +1.04%p였고 CPU는 8.31% 늘었다. [앞선 비교](2026-12-11-d421-opening-depth.md)에서 저점 57묶음의 차이는 +7.02%p였지만 차이가 있는 묶음은 네 개뿐이었다. 방향은 양측 정확 부호검정 p=0.125로 확인되지 않았다. 새 시드에서 손이 낮게 시작하는 조건만 겨냥한다.

P는 정식 D421의 36노드 연구 기준이다. Y는 이미 사용 중인 멀리건 전 저점 분류가 참인 자신의 경기만 첫 일곱 라운드에 W와 같은 72노드를 사용한다. 덱에 비용 2 이하 하수인이 6장 이상이면 시작 손에 해당 하수인이 없는 경우가 저점이다. 그 외 덱은 비용 3 이하 카드가 전혀 없는 경우가 저점이다. 저점 정보는 내 시작 손·덱과 카드의 비용·역할에서 나온다. 멀리건 정책, 카탈로그, 상대 D421 36노드와 다른 모든 정책은 유지한다.

시드 기점 `75920891`, 승인 v0.38.0 403종, 16상성 각 36묶음, 상성마다 9직업 네 번씩, 선후공과 두 정책 총 2,304경기를 사전 고정한다. 같은 시드·좌석·덱의 결과를 짝지어 점수 차이를 계산한다. 저점에서 개선·악화가 있는 묶음을 대상으로 양측 정확 부호검정을 한다. 180개 이상 유효 저점 묶음에서 저점 승점 +5%p 이상, p<0.05, 표준 승점 −2%p 이상, 후보 CPU 대조의 107% 이하와 결정 p95 50ms 이하를 모두 충족할 때만 이 후보를 후속 검토한다. 같은 CPU 한도의 저점·표준 성적과 신뢰구간도 공개한다. 결과는 전체 대진이 끝난 뒤 한 번 판정한다. 승격은 별도 검증이 필요하다.

```sh
node /workspace/scratch/wayrune-ai-dec10/scripts/run-approved-hour-slot.mjs \
  /workspace/scratch/wayrune-ai-d421-low-floor-depth \
  /workspace/scratch/approved-dec10-runs/d421-low-floor-depth-75920891.jsonl \
  /workspace/scratch/wayrune-ai-d421-low-floor-depth/data/cards/v0.38.0.json \
  /workspace/scratch/wayrune-ai-d421-low-floor-depth/data/designs/dec10-base/roster-v0.38.0.json
```
