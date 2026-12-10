# D417 패치의 독립 대진 범위 확대

v0.38.0 승인 403종, D417 전투 규칙과 연구 코드 `3cfefa5`의 네 정책·36노드·54턴·650행동을 고정한다. 이전 v0.38.0 544경기에서 표준 저점 20묶음과 상성당 4묶음이었다. 이 비교는 동일 환경에서 표본과 상성 범위를 확보한다. v0.36.0 및 이전 v0.38.0 성적은 합산하지 않는다.

시드 기점은 41320387, 43390631, 45460489, 47362753이다. 네 패널에 각 표준 64묶음과 미라클 4묶음, 각 묶음에 같은 내 덱·상대 덱·상대 A, 선후공과 A/B/C/D를 사용한다. 표준 256묶음·2,048경기, 별도 미라클 16묶음·128경기다. 표준 덱 유형은 공격·시너지·컨트롤·전설이며 별도 미라클이 있다. 이전에 고정한 I263의 검증 요건을 사용한다. 네 패널을 끝내기 전에는 점수를 사용해 중단하거나 예산을 바꾸지 않는다.

각 파일은 `d417-coverage-<시드 기점>.jsonl`이다. 정상 중지로 돌아온 회차는 같은 원장을 다시 열고 다음 미실행 키부터 이어간다. 카탈로그와 로스터를 둘 다 명시한다.

```sh
node scripts/run-approved-hour-slot.mjs /workspace/scratch/wayrune-ai-d417-patch \
  /workspace/scratch/approved-dec10-runs/d417-coverage-41320387.jsonl \
  /workspace/scratch/wayrune-ai-d417-patch/data/cards/v0.38.0.json \
  /workspace/scratch/wayrune-ai-d417-patch/data/designs/dec10-base/roster-v0.38.0.json
node scripts/summarize-approved-coverage.mjs /workspace/scratch/approved-dec10-runs d417
```
