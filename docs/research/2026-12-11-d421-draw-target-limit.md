# 드로우 카드 인스턴스당 하나의 표본 대상

D417 v0.38.0 네 패널의 고정 미라클에서 C−A는 −21.88%p였다. 32경기 중 24경기의 첫 선택이 바뀌었고 승리에서 패배로 바뀐 7건을 재생했다. 그 일곱 장면에서 표본 평가값만 반영하지 않으면 C의 첫 선택이 유지됐다. 표본화 뒤 소비 노드를 일반 탐색에 복구하면 모든 첫 선택이 A와 같아졌다. 이 복구는 원인 진단용 모의 비교이며 후보에게 추가 예산을 부여하지 않는다. 속한 직업이나 패 개별 카드의 밸런스를 판단하지 않는다.

시드 4118518740의 4턴에서 일반 후보 루트 평가에 9노드가 들었다. 이후 독칼의 세 대상 표본에 27노드를 써 36노드가 소진됐다. 기준 A는 마나 망령을 공격했고 C는 비밀지기를 냈다. 다른 패배에서도 한 카드에 표본 대상이 반복됐다.

F는 C의 전체 루트 평가와 표본별 행동·대상 고정 조건을 유지한다. 표본 대상 후보가 여러 개면 플레이할 실제 카드 인스턴스마다 기존 루트 점수가 가장 높은 하나만 표본화한다. 다른 대상은 평소 탐색 후보로 둔다. 뽑기를 모의하는 카드나 대상을 이름으로 제한하지 않는다. 뽑힌 실제 카드와 서버 난수는 추정에 쓰지 않는다. 36노드, 표본 수와 후속 규칙은 동일하다. A/C/F와 상대 A에 D421을 공통 적용한다.

새 시드 기점 56281037, 표준 16상성 × 4묶음 및 미라클 네 상대 유형 × 16묶음을 고정한다. 같은 덱·상대·양 좌석의 A/C/F 총 768경기다. 미라클 F−C를 주 지표로 하며 적어도 60개 유효 묶음과 +5.00%p 이상, 95% 짝비교 근사 하한 >0을 요구한다. 같은 CPU 한도와 미라클 F−A를 따로 보고한다. 표준 F−C의 관측 하락폭이 5%p보다 크면 추가 심사를 보류한다. 이 시험은 개발 예선이고 정식 승격에 쓰지 않는다. 진단 시드는 전부 제외한다.

```sh
node /workspace/scratch/wayrune-ai-dec10/scripts/run-approved-hour-slot.mjs \
  /workspace/scratch/wayrune-ai-d421-draw \
  /workspace/scratch/approved-dec10-runs/d421-draw-target-56281037.jsonl \
  /workspace/scratch/wayrune-ai-d421-draw/data/cards/v0.38.0.json \
  /workspace/scratch/wayrune-ai-d421-draw/data/designs/dec10-base/roster-v0.38.0.json
node /workspace/scratch/wayrune-ai-dec10/scripts/summarize-d421-study.mjs \
  /workspace/scratch/approved-dec10-runs/d421-draw-target-56281037.jsonl
```
