# D417 패치에서 9직업 저점 멀리건 재측정

v0.38.0 403종과 정식 D417 전투 규칙을 사용한다. v0.36.0에서 관측한 저점 멀리건 Q의 성적은 참고 자료로 보존한다. 멀리건 평가식과 저점 조건은 9직업 비교 코드 `3292400`과 같고, 새 환경에서 A부터 다시 비교한다. 이전 원장 수치를 합치지 않는다.

새 시드 기점 38641253, 16유형 상성마다 아홉 직업 × 양 좌석 × A/Q로 576경기와 144묶음이다. 같은 덱·시드·상대 A와 36노드를 사용한다. 유효 표준 140묶음, 저점 40묶음, 표준 승점 차이 +1.00%p 이상과 95% 짝비교 근사 하한 >0을 예선 기준으로 고정한다. 비저점 좌석은 행동·승점·경기 종료 조건이 동일해야 한다. 이 예선은 승격 판정에 쓰지 않는다.

```sh
node /workspace/scratch/wayrune-ai-dec10/scripts/run-approved-hour-slot.mjs \
  /workspace/scratch/wayrune-ai-d417-opening \
  /workspace/scratch/approved-dec10-runs/d417-opening-transfer-38641253.jsonl \
  /workspace/scratch/wayrune-ai-d417-opening/data/cards/v0.38.0.json \
  /workspace/scratch/wayrune-ai-d417-opening/data/designs/dec10-base/roster-v0.38.0.json
```

[새 카드 기준선](https://github.com/Sonjuwan/card-duel/blob/d8e77d9d66648e0ec42d5a7715f8696879b9811d/docs/research/2026-12-11-d417-patch-baseline.md) · [이전 Q 결과](https://github.com/Sonjuwan/card-duel/blob/3292400ab0aebfffc2ae51b3c84adf14a3647672/docs/research/2026-12-11-opening-nine-class-transfer.md)
