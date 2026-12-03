# T032 · 전장 정리가 상대 전개에 미치는 영향

통합 기획 `02d4dfa`의 D106·D222·D272와 T032에 따른다.
정식 v0.386.0의 카드 v0.33.0, Node v24.22.3, 연구 엔진
`t032-v2:8f39ae1`을 사용했다. 기존 검증의 재개 지점은
[빅·미드레인지 연구 기록](T032-AGGRO-BIG-MIDRANGE.md)이다.

완료 대진을 재생했을 때 전장 정리가 일어난 19번 중 16번은 상대가
그 직전 턴에 새 하수인을 냈다. 기존 턴 시작 정리 예측은 상대가
추가 행동 없이 턴을 넘기는 경우를 계산한다. 실험 후보는 우리 쪽
하수인이 다음 턴 시작에 전장을 정리할 때, 상대가 그 전에 전개할 수
있는 평범한 하수인 한 장을 가상으로 내 본다. 상대 직업의 공개
연습 덱과 보이는 마나를 사용해 비용 3 이하의 하수인을 고른다.
실제 상대 손패의 카드 정체와 덱 순서는 사용하지 않는다.

합법적으로 전개했을 때의 전장 점수와 우리 턴 시작 뒤 남은 전장
점수를 실제 엔진으로 비교한다. 전장 정리가 없앴을 이득으로 본
부분은 최대 평가점수 4점, 전개와 보류를 반씩 반영한 뒤 최대
2점이다. 이 차이에 기존 정리 생존 할인 0.35 또는 0.70을
곱한다. 즉시 공격이나 카드 사용 효과가 큰 하수인은 예시에서
제외한다. 표본의 전개 이득을 실제 상대가 반드시 하수인을 낸다는
가정으로 해석할 수 없다.

첫 개발 비교는 어그로 7직업 대 빅·미드레인지 9직업의 126조건에
두 묶음씩 배정한다. 대조군과 후보 모두 96노드 초반 탐색,
턴 시작 전장 정리 및 임시 공격력 분리를 쓴다. 두 정책에 같은
덱과 시드, 6노드 상대를 주고 선후공을 교대한다. 상대 덱 변형도
두 정책에서 같게 한다. 새 순번 `0x90b30000`의 252묶음,
1,008경기 예산으로 먼저 효과의 방향을 확인한다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/opening-clear-development-v033-screen.json" 252 '' opening-clear-development-v033-screen "$private/wayrune-v0.33.0.json"
```

## 새 대진의 개발 결과

실행 코드 `709abfb`. 유효 252묶음, 신규 1,008경기, 재사용
0건이다. 기존 전장 정리 예측 대비 승점은 **+1.59%p**였고,
미드레인지 +2.78%p, 빅 +0.40%p였다. 대조군 CPU는 120.096초,
후보는 129.676초로 7.98% 증가했다. 504개 좌석 쌍에서 행동이
달라진 쌍은 98개다.

이 표본은 전장 정리 예측에 대한 한 가지 변경의 개발 비교다.
미드레인지 상대에서 방향이 양수였고, 앞선 개발 비교에서 기존
전장 정리·임시 공격력 평가도 미드레인지 상대 +3.97%p였다.
두 변경을 함께 적용해 현행 연구 포트폴리오를 대조군으로 두는
새 개발 대진을 구성한다. 양쪽의 어그로 7직업과 상대 미드레인지
9직업은 같고, 6노드 상대에는 `0x90b40000`에서 4묶음씩,
90노드 상대에는 `0x90b50000`에서 2묶음씩 배정한다. 더 높은
상대 예산은 두 정책에 동시에 적용한다. 6과 90노드는 각각
별도로 산출한다.

정식 v0.387.0 공개 패키지의 실제 카탈로그 607개 항목은 연구의
v0.33.0과 일치했다. D305 전사 카드 사양은 아직 배포 전이다.
v0.383.0부터 확인한 엔진 소스 트리도 일치한다.
[최신 통합 기획과 배포 기록](https://github.com/Sonjuwan/card-duel/blob/2b416ddc084db72e0212c6949012acd29e105345/docs/design-master/verification/2026-12-04/v0387-training-frame/README.md)

```bash
node apps/cli/adaptive-lab/compare.ts "$private/opening-clear-development-v033-midrange-direct-screen.json" 252 '' opening-clear-development-v033-midrange-direct-screen "$private/wayrune-v0.33.0.json"
node apps/cli/adaptive-lab/compare.ts "$private/opening-clear-development-v033-midrange-opponent90-screen.json" 126 '' opening-clear-development-v033-midrange-opponent90-screen "$private/wayrune-v0.33.0.json"
```

| 미드레인지 상대 예산 | 신규 경기 | 유효 묶음 | 승점 차이 | 개발용 95% 구간 | 대조군 → 후보 CPU |
|---|---:|---:|---:|---:|---:|
| 6노드 | 1,008 | 252 | +5.95%p | +2.68~+9.22%p | 110.924 → 131.509초 |
| 90노드 | 504 | 126 | +1.59%p | −2.82~+6.00%p | 72.849 → 82.197초 |

두 비교 모두 재사용 0건이며, 위 구간은 개발 표본의 정규 근사다.
90노드 표본에서 주술사 어그로만 집계한 관측값은 +11.11%p
(18묶음)였다. 앞선 주술사 독립 비교에서도 32노드 미드레인지
상대의 관측 차이가 +4.98%p였다. 새로운 90노드 대진에서 같은
주술사와 미드레인지 9직업에 14묶음씩 배정해 방향을 재확인한다.
시드 슬롯은 `0x90b60000`이다. 이 별도 개발 표본에서
+7.5%p 이상이면 독립 검증의 고정 예산을 산정한다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/opening-clear-development-v033-midrange-shaman-opponent90-screen.json" 126 '' opening-clear-development-v033-midrange-shaman-opponent90-screen "$private/wayrune-v0.33.0.json"
```
