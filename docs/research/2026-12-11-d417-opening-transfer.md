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

## 예선 완료

신규 576경기, 재사용 0경기, 완주 576경기다. 표준 144묶음에서 Q−A **−0.35%p**(95% 근사 −2.81~+2.11%p), 저점 53묶음에서는 **−0.94%p**(−13.18~+11.30%p)였다. 표준 묶음 6개 상승·7개 하락이다. 후보는 288경기 중 첫 선택을 42경기에서 바꾸었다. 두 자리에서 모두 저점 조건과 기본 행동의 공통 여부를 확인했다. v0.36.0의 관측된 상승은 이 새 환경에서 재현되지 않았고, 카드 효과의 인과는 분리 검증하지 않았다. 기준 A를 유지한다.

시드 3706981240에서 Q는 전멸의 비수를 남겨 패배했고, 같은 손을 전부 교체한 A는 이겼다. 시드 1200472004에서는 Q가 형틀장인 베르코를 남기고 이겼다. 시작 손과 게임 종료를 모두 재현했다. D417에서 효과가 달라진 두 수집 카드가 시작 손에 있던 좌석은 5개이며, 후보의 첫 선택이 바뀐 좌석은 하나였다. 이 부분 표본으로 카드 개별 효과를 판정하지 않는다. A/Q CPU는 164.69/163.98초, Linux p95는 18.01/18.02ms이며 엔진·연구 회귀 644건 및 Node 24 타입 검사를 통과했다.

[집계와 원장 해시](2026-12-11-d417-opening-transfer-results.json)
