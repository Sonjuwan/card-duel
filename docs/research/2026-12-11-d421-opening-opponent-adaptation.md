# D421 상대의 멀리건도 바꾼 개발 비교

I263, D396·D407·D409·D414, `design/master@1eb41ae`를 기준으로 한다. 전설형 상대 고정 대진의 BM−P는 +2.45%p였고 95% 근사 하한이 −0.01%p였다. 실제 재생에서 같은 시드 `1160612649`의 선공은 BM이 승점을 얻었고 후공은 잃었다. 상대도 멀리건에서 적극적으로 손을 바꿀 때 효과가 어떻게 달라지는지 별도로 조사한다. [완료한 전설형 대진과 실제 재생](https://github.com/Sonjuwan/card-duel/blob/09d17b7/docs/research/2026-12-11-d421-aggro-opening-holdout.md#독립-검증-완료)

승인 v0.38.0 카탈로그와 편성 403종, D421 규칙, 36노드를 고정한다. 새 어그로 덱과 고정 전설형 상대 덱을 주고 네 셀에서 같은 시드의 양 좌석을 실행한다. A와 P는 이 D421 조건에서 같은 전투 규칙을 사용한다. BM 적용 시 멀리건에서만 B가 켜진다. 멀리건을 결정할 때는 상대 손패나 덱을 입력하지 않는다.

| 셀 | 어그로 판단 | 상대 판단 |
| --- | --- | --- |
| S00 | P | A |
| S10 | BM | A |
| S01 | P | BM |
| S11 | BM | BM |

새 시드 기점 `164307347`, 72묶음, 576경기의 개발 대진이다. 계획 SHA-256 `765173bea149d8a5fb83c3dee495b779e99b228a8d68bd6e6efe4a473c2ceedb`, 새 어그로 72목록·고정 전설형 상대 9목록이다. 기존 두 독립 대진과 모든 가용 계획에서 시드·어그로 덱 중복 0을 확인했다. S10−S00과 S11−S01, 두 차이의 차이를 짝으로 집계한다. 상대의 변화만 있는 S01−S00도 별도로 기록한다. 개발 결과는 독립 대진 및 승격 판정에 합산하지 않는다.

```sh
node apps/cli/four-policy-pilot.ts --mode development --phase opening-opponent-cross \
  --seed 164307347 --repeats 72 --checkpoint "$journal" \
  --catalog data/cards/v0.38.0.json --roster data/designs/dec10-base/roster-v0.38.0.json
```

Node 24 타입 검사를 통과했다. 09:28:33 KST에 실제로 시작했고 원장 잠금과 첫 경기 키 `9db4a46eec5e61d6e40415e5453b60174f6f9060ba2ab2184ed29490f1cd8921`를 확인했다. 실험 실행 파일과 계획은 비공개 작업 원장으로 보존한다.
