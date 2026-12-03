# T032 초반 교환 연구 · 2026-12-03 KST

D106·D222·D272를 적용했다. 기획 `7fcaee3`, 연구 출발점 `422e3a9`,
카드 v0.32.0 및 원장 호환 프로토콜 `t032-v2:8f39ae1` 기준이다.
첨부 체크포인트 복사본의 68,350경기에서 보존한 선두 강도를 대조군과
후보 모두에 복원했다. 9직업의 순환 상대 및 양쪽 네 덱 유형 교차
144조건에서 같은 덱·시드·좌석별 상대 정책을 사용했다.

두 정책의 내부 탐색 한도는 새 실험에 한해 16으로 맞췄다. 엔진이
보장하는 합법 루트 전체 평가는 공통 예외다. 후보는 예산에 여유가
있는 초반 전장에서 자신의 상위 두 행동이 근접하면 상대의 공개 하수인
공격을 각 최대 두 건 확인한다. 사적인 손패·비밀·서버 난수는 판단에
들어가지 않는다. 후보 옵션은 기본적으로 꺼져 있다.

| 개발 실험 | 신규 경기 | 재사용 | 유효 묶음 | 평균 승점 차이 | CPU |
|---|---:|---:|---:|---:|---:|
| 양쪽 전장이 있는 초반에 반격 탐색 예산 예약 | 576 | 0 | 144 | −2.08%p | 120.686초 |
| 첫 행동 평가가 가까울 때에만 예산 예약 | 576 | 0 | 144 | 0.00%p | 114.918초 |

첫 후보는 284회 반격 비교에서 18회 선택을 바꿨다. 두 번째 후보는
처음부터 선택이 가까운 경우에만 노드를 예약해 203회 비교에서 12회
선택을 바꿨다. 초반 4턴 내 하수인·무기 원인으로 상대에게서 제거한
하수인 수에서 같은 원인으로 잃은 아군 수를 뺀 값은 경기당 +0.035였다.
두 개발 표본은 별도 시드로 실행했으며, 차이 자체를 후보 간 실측 비교로
해석하지 않는다. 144묶음의 95% 구간 반폭은 22.64%p다.

두 번째 후보는 새 독립 시드 1,152묶음으로 최종 승점을 검증한다.
95% 구간 하한 +2%p 초과를 채택 기준으로 고정했다. 독립 대진 결과가
기준을 충족하지 않으면 기존 AI를 유지한다. 체크포인트는 단계별로
저장하고, 승점 판정은 고정 예산을 채운 시점에 한 번 한다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/reply-screen.json" 144 "$ledger" reply-screen
node apps/cli/adaptive-lab/compare.ts "$private/selective-screen.json" 144 "$ledger" selective-screen
node apps/cli/adaptive-lab/compare.ts "$private/selective-holdout.json" 576 "$ledger" selective-holdout
node apps/cli/adaptive-lab/compare.ts "$private/selective-holdout.json" 576 "$ledger" selective-holdout
```

## 선택적 반격 탐색의 독립 결과

독립 1,152묶음은 신규 4,608경기, 재사용 0, CPU 795.528초였다.
평균 승점 차이 −0.26%p, 95% 구간 −8.26~+7.74%p. 초반 순교환
차이 −0.010기로 개발 때의 순교환 개선이 재현되지 않았다. 반격 비교
1,650회 중 144회에서 재순위가 발생했다. 기존 AI를 유지했다.

## 전장이 같은 선택 제외

둘 중 어느 하수인이 영웅을 공격하든 상대 턴의 전장이 같은 사례를
확인했다. 카드 ID·전장 순서·생명력·효과는 유지하고 해당 턴 공격 횟수
차이만으로 전장을 서로 다르다고 간주하지 않는다. 초기 개발 실행에서
이 횟수의 처리 오류를 전용 테스트로 확인한 뒤 별도 체크포인트로
재실행했다. 같은 개발 시드의 수정 실행은 144묶음, 신규 576경기,
재사용 0, CPU 98.430초, 순교환 +0.038기, 승점 차이 0.00%p였다.
반격 비교가 203회에서 143회로 줄었고 선택은 13회 바뀌었다.
해당 후보도 별도 시드의 1,152묶음으로 검증한다.

## 반격 검색 순서와 같은 턴 탐색

4회차는 선두 두 선택을 유지하고, 공개 공격의 제한된 두 후보를
하수인 제거 기대치와 반격 손실로 우선 정렬했다. 공통 개발 시드에서
144묶음, 신규 576경기, 재사용 0, CPU 138.279초, 승점 +0.35%p,
순교환 +0.028기였다. 관측 승점의 95% 구간은 −22.29~+22.98%p다.
3회차보다 CPU 시간이 늘었고 순교환 지표가 낮아 별도 채택 검증으로
넘기지 않았다.

5회차는 단순 반격 규칙을 더 조정하는 대신, 기존 같은 턴 탐색에서
먼저 펼친 가지가 남은 평가 노드를 모두 사용할 수 있는 문제를 겨냥한다.
처음 8턴에 한해 여러 유력한 첫 행동의 후속 행동을 한 개씩 번갈아
평가한다. 공통 개발 시드와 같은 16노드 한도를 적용한다.

5회차 개발 표본은 신규 576경기, 유효 144묶음, 재사용 0, CPU
133.323초, 승점 +1.39%p, 순교환 +0.028기였다. 독립 검증으로
넘겼다. 6회차는 같은 턴 후속 분기에서 이미 구현된 도발 필터와
동일 카드 행동의 중복 제거를 적용했다. 동일 개발 시드에 신규 576경기,
유효 144묶음, 재사용 0, CPU 96.624초, 승점 +1.74%p, 순교환
+0.014기였다. CPU는 실험의 관측값이며 동시 작업 및 실행 시점 차이가
있어 두 후보의 실제 지연 시간 개선을 증명하지 않는다.

3회차 독립 검증은 신규 4,608경기, 유효 1,152묶음, 재사용 0,
CPU 942.373초, 승점 +0.35%p, 95% 구간 −7.66~+8.35%p,
순교환 −0.002기였다. 관측 개선은 채택 기준에 미달했다.

6회차 필터의 초기 검증은 중단했다. 면역 도발 하수인이 다른 공격을
차단하면 안 되고, 같은 카드라도 손패 공격력 강화 등 상태가 다른
복사본은 유지해야 한다. 회귀 테스트에서 두 조건을 각각 확인했다.
수정한 후속 분기 필터와 첫 행동까지 적용하는 7회차 후보를 새
체크포인트로 실행하며, 이전 검증의 데이터를 합산하지 않는다.

수정 후 6회차는 동일 개발 시드 144묶음, 신규 576경기, 재사용 0,
CPU 98.336초에서 +1.74%p를 재현했다. 첫 행동까지 거르는 7회차는
144묶음, 신규 576경기, 재사용 0, CPU 109.958초, 승점 +2.08%p,
순교환 +0.035기였다. 승점 상승 6묶음 중 4묶음이 어그로였고, 이
분포는 개발 표본의 관측이다. 새 독립 시드 1,152묶음을 실행한다.

8회차는 같은 턴 후속 분기에서 아군 손실 대비 제거 이득이 있는 공개
교환을 먼저 평가한다. 카드·효과 값과 총 탐색 한도는 보존한다.
같은 개발 시드 144묶음, 신규 576경기, 재사용 0, CPU 97.047초,
승점 +2.43%p, 순교환 +0.045기였다. 95% 구간 −20.20~+25.07%p의
개발 신호라 독립 시드 1,152묶음으로 검증한다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/roots-screen-v4.json" 144 "$ledger" roots-screen
node apps/cli/adaptive-lab/compare.ts "$private/pruned-screen-v4.json" 144 "$ledger" pruned-screen
node apps/cli/adaptive-lab/compare.ts "$private/trade-screen.json" 144 "$ledger" trade-screen
node apps/cli/adaptive-lab/compare.ts "$private/balanced-holdout.json" 576 "$ledger" balanced-holdout
node apps/cli/adaptive-lab/compare.ts "$private/roots-holdout-v4.json" 576 "$ledger" roots-holdout
node apps/cli/adaptive-lab/compare.ts "$private/trade-holdout.json" 576 "$ledger" trade-holdout
```

각 독립 검증 명령은 같은 설정으로 두 번 실행한다. 원장과 수치
체크포인트는 `/workspace/scratch/t032-private/`에만 보존한다.

5회차 독립 검증은 신규 4,608경기, 유효 1,152묶음, 재사용 0,
CPU 865.971초였다. 승점 −0.15%p, 95% 구간 −8.15~+7.85%p,
순교환 −0.003기. 어그로 288묶음도 평균 승점 0.00%p였다.
개발 관측을 재현하지 못해 기존 AI를 유지했다.

## 시작 손패 연구

어그로 시작 손패 576개를 별도 개발 시드로 관측했다. 1~2마나
이하 하수인이 없는 손패는 85개였으며 그중 24개는 비용 2 이하의
제압 주문을 포함했다. 기존 전술 AI는 싼 하수인이 없으면 이미
3마나 이상을 교체한다. 9회차에서는 해당 어그로 손패에서 저비용
제압 주문도 교체해 첫 턴 하수인 전개 기회를 한 번 더 얻는 가설을
검증한다. 하수인이 있는 손패, 다른 전략의 교체, 전투 중 정책은
기존 결정을 유지한다. 지표는 변경된 교체 수, 첫 턴 하수인 전개율,
동일 조건 승점 및 CPU다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/mulligan-screen.json" 288 "$ledger" mulligan-screen
```

7회차 독립 검증은 신규 4,608경기, 유효 1,152묶음, 재사용 0,
CPU 815.788초, 승점 +0.63%p, 95% 구간 −7.37~+8.63%p,
순교환 +0.012기였다. 개발 표본의 향상 폭을 재현하지 못했고,
채택 기준에는 미달했다.

9회차 개발 비교는 어그로 36조건, 유효 288묶음, 신규 1,152경기,
재사용 0, CPU 196.810초였다. 교체 선택 25건을 바꿨지만 첫 턴
하수인 전개율은 −0.52%p, 최종 승점 차이는 0.00%p였다.
10회차는 다른 가설을 시험한다. 선공 어그로 시작 손패 288개 중
27개에는 1마나 하수인이 없고 2마나 하수인이 두 개 이상 있었다.
이때는 기존 교체 이후에도 남는 2마나 하수인 중 한 장만 더 바꿔,
2턴에 낼 카드 한 장을 보존하면서 1턴 전개를 모색한다. 9회차와
같은 개발 시드를 사용하고 선공 전개율을 별도로 기록한다.

8회차 독립 검증은 신규 4,608경기, 유효 1,152묶음, 재사용 0,
CPU 751.061초, 승점 +0.04%p, 95% 구간 −7.96~+8.05%p,
순교환 +0.018기였다. 안정적인 승점 개선은 확인되지 않았다.

10회차 개발 비교는 어그로 36조건의 신규 1,152경기, 유효 288묶음,
재사용 0, CPU 186.553초였다. 교체는 28건 달라졌고 선공 첫 턴의
하수인 전개율 +2.43%p, 전체 자리에서 +1.22%p, 최종 승점
+0.69%p였다. 새 독립 시드 1,152묶음으로 검증한다. 11회차는
같은 조건에서 손패 순서 대신 카드의 기본 공격력+생명력이 낮은
2마나 하수인을 교체한다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/curve-screen.json" 288 "$ledger" curve-screen
node apps/cli/adaptive-lab/compare.ts "$private/curve-holdout.json" 576 "$ledger" curve-holdout
node apps/cli/adaptive-lab/compare.ts "$private/curve-holdout.json" 576 "$ledger" curve-holdout
node apps/cli/adaptive-lab/compare.ts "$private/curve-quality-screen.json" 288 "$ledger" curve-quality-screen
```

11회차는 개발 표본 288묶음, 신규 1,152경기, 재사용 0, CPU
198.970초였다. 교체 28건과 선공 첫 턴 전개율 +2.43%p는 10회차와
같았으며 승점 차이는 +1.04%p였다. 10회차 독립 검증을 먼저 마친다.

## 원장 노드 설정 재현

원장 설정 6노드에서 루트 필터와 교환 우선순위 후보를 공통 개발 시드로
비교했다. 각 신규 576경기, 유효 144묶음, 재사용 0이며 둘 다 평균
승점 +0.35%p였다. 루트 필터의 CPU는 88.657초, 교환 우선순위의
CPU는 84.927초였다. 별도의 탐색 예산 실험은 덱·정책·상대 6노드를
고정하고 실험군만 16노드로 올렸다. 동일 144묶음에서 초반 순교환
+0.056기였으나 승점 차이는 0.00%p였다. CPU는 대조군 35.648초,
실험군 39.757초였다. 이 예산 실험은 동일 탐색 한도에서의 정책
개선 검증과 구분한다.

다음 개발 후보는 6노드 하에서 루트 필터의 적용 구간만 첫 4턴에서
첫 6턴으로 늘려, 초반 전장 이득을 승점으로 이어갈 수 있는지 본다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/roots-native-screen.json" 144 "$ledger" roots-native-screen
node apps/cli/adaptive-lab/compare.ts "$private/trade-native-screen.json" 144 "$ledger" trade-native-screen
node apps/cli/adaptive-lab/compare.ts "$private/budget-screen.json" 144 "$ledger" budget-screen
node apps/cli/adaptive-lab/compare.ts "$private/extended-screen.json" 144 "$ledger" extended-screen
```

첫 6턴까지의 적용 실험은 신규 576경기, 유효 144묶음, 재사용 0,
CPU 77.670초, 평균 승점 +0.35%p, 순교환 +0.038기였다. 첫 4턴
후보와 집계 차이가 없어 적용 구간 확대는 보류한다.

10회차 독립 검증은 신규 4,608경기, 유효 1,152묶음, 재사용 0,
CPU 706.247초였다. 교체 104건이 달라졌고 선공 첫 턴 하수인
전개율은 +1.91%p, 전체는 +0.95%p였다. 최종 승점은 +0.17%p,
95% 구간 −7.83~+8.18%p로 채택 기준에 미달했다. 11회차도
개발 시드와 겹치지 않는 1,152묶음으로 확인한다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/curve-quality-holdout.json" 576 "$ledger" curve-quality-holdout
node apps/cli/adaptive-lab/compare.ts "$private/curve-quality-holdout.json" 576 "$ledger" curve-quality-holdout
```

## 전장 우위를 승점으로 바꾸는 가설

전장 순교환 개선이 여러 후보에서 승점 개선으로 연결되지 않았다.
원장 6노드에서 어그로 AI의 특정 공개 전장에 한해 상대 영웅 피해
가중치 하나를 +0.20 한다. 자기 하수인이 더 많고 전장 공격력도
상대보다 3 이상 높을 때, 첫 6턴에서만 적용한다. 상대 손패 정보,
덱, 나머지 가중치 및 상대 탐색 한도는 그대로다. 새 개발 시드의
36조건, 288묶음으로 행동과 승점이 함께 바뀌는지 측정한다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/pressure-screen.json" 288 "$ledger" pressure-screen
```

가중치 후보는 어그로 36조건 신규 1,152경기, 유효 288묶음, 재사용
0, CPU 161.711초였다. 같은 공개 상태에서의 상위 선택 차이는 87건,
그중 최종 승점 차이는 10건, 평균 승점 +0.69%p, 순교환 −0.017기였다.
개발 95% 구간 −15.31~+16.70%p로 채택 근거는 없다.

다음 후보는 T032 기준의 전술 I 정책 대신, 엔진에 이미 있는 공개
정보 평가 정책 2를 후보의 첫 4턴에만 켠다. 이번 비교는 기존 정책
묶음 전체의 효과를 측정하고 구성 요소별 효과는 별도로 식별해야
한다. 덱과 양측 탐색은 6노드로 고정한다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/version-screen.json" 144 "$ledger" version-screen
```

11회차 독립 검증은 신규 4,608경기, 유효 1,152묶음, 재사용 0,
CPU 831.368초였다. 교체 111건이 달라졌으며 선공 첫 턴 전개율
+1.56%p, 전체 +0.78%p였다. 승점은 +0.26%p, 95% 구간
−7.74~+8.26%p로 채택 기준에 미달했다.

공개 정보 평가 정책 2의 첫 4턴 적용은 개발 144묶음, 신규 576경기,
재사용 0, CPU 93.842초, 승점 +0.69%p였다. 같은 공개 상태에서
다른 상위 행동 90건 중 18건에서 최종 승점도 달랐다.

동전으로 새롭게 낼 수 있는 카드를 후속 탐색에서 먼저 비교하는
후보는 개발 288묶음, 신규 1,152경기, 재사용 0, CPU 197.210초,
승점 +0.35%p, 순교환 −0.010기였다. 탐색 한도는 6노드였다.

## 공개 정보에 따른 상대 유형 추정

원장의 AI 독립 대진 10,512경기를 중복 없이 확인했다. 경기 종료 시
최대 확률 유형의 정확도는 5,154/10,512(49.0%)였다. 실제 중속 덱
2,632경기 중 2,273경기, 빅덱 2,624경기 중 2,355경기를 어그로로
추정했다. 공개 행동으로 어그로에 누적하는 증거만 절반으로 조정한다.
공개 정보 추정의 초반 정확도와 승점을 별도 측정한다. 원장 전체의
보존 강도가 0이 아닌 77조건만 사용한다. 상대 덱 유형 라벨은 실행 후
정확도 계산에 쓰며 AI 선택에 전달하지 않는다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/evidence-scale-screen.json" 308 "$ledger" evidence-scale-screen
```

연구 도중 최신 기획 `68ddf35`의 통합 인계에서도 T032는 이 연구
브랜치에서 이어가는 범위다. 게임 코드 배포와 연구 결과를 독립적으로
관리한다.

어그로 증거 0.50 후보는 개발 308묶음, 신규 1,232경기, 재사용 0,
CPU 243.851초였다. 짝지은 초반 관측 616건에서 기존 추정 230건
정답(37.34%), 후보 251건 정답(40.75%)으로 +3.41%p였다.
승점 +0.49%p, 95% 구간 −14.99~+15.96%p였다. 새 독립 시드
1,232묶음에서 재검증한다.

기존 원장의 사후 확률에 가중치를 적용하는 진단에서 0.75 보정은
최대 확률 추정 정확도가 49.03%에서 51.76%로 올랐다. 0.50의
사후 보정은 평균 로그 손실은 더 작았으나 최대 확률 정확도는 낮았다.
이 진단은 저장된 경기 종료 확률에 대한 결과다. 실제 누적 규칙의
초반 정확도는 0.75 후보를 별도로 실행해 확인한다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/evidence-scale-holdout.json" 616 "$ledger" evidence-scale-holdout
node apps/cli/adaptive-lab/compare.ts "$private/evidence-scale-holdout.json" 616 "$ledger" evidence-scale-holdout
```

어그로 증거 0.75 후보는 별도 개발 308묶음, 신규 1,232경기,
재사용 0, CPU 294.431초였다. 초반 추정 정답은 228/616(37.01%)에서
251/616(40.75%)로, 평균 로그 손실은 1.3909에서 1.3703으로 바뀌었다.
승점 차이는 +0.16%p였으며, 정확도 개선을 승점 개선으로 해석하지
않는다. 다음 후보는 두 정책 모두 0.75 보정을 써서 추정 규칙을
고정한 뒤, 첫 6턴에서 상위 두 유형 확률 차가 20%p 이상인 때만
복원 대응 강도의 1.5배를 적용한다. 해당 선택 수와 승점을 기록한다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/evidence-light-screen.json" 308 "$ledger" evidence-light-screen
node apps/cli/adaptive-lab/compare.ts "$private/evidence-confidence-screen.json" 308 "$ledger" evidence-confidence-screen
```

보정 규칙을 고정하고 확신 구간의 대응 강도만 올린 비교는 신규
1,232경기, 유효 308묶음, 재사용 0, CPU 241.469초였다. 강화
조건을 만족한 판단은 1,767회였으나, 초반 정답은 양쪽 모두 246/616,
승점 차이는 0.00%p였다. 증거를 더 많이 반영하는 것만으로 승점이
오르지 않았다.

다음 후보는 원래 증거 규칙에서 입력 한 가지씩만 바꾼다. 첫 후보는
저비용 카드의 어그로 증거를 저비용 하수인으로 제한한다. 두 번째
후보는 상대 영웅 공격이 어그로 점수를 올리는 기간을 상대의 첫
두 턴으로 제한한다. 별도 개발 시드를 사용한다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/evidence-card-kind-screen.json" 308 "$ledger" evidence-card-kind-screen
node apps/cli/adaptive-lab/compare.ts "$private/evidence-face-window-screen.json" 308 "$ledger" evidence-face-window-screen
```

어그로 증거 0.50 후보의 독립 검증을 새 시드로 마쳤다. 신규
4,928경기, 유효 1,232묶음, 재사용 0, CPU 982.905초였다. 초반
정답은 870/2,464(35.31%)에서 1,001/2,464(40.63%)로
+5.32%p 재현됐다. 최종 승점은 −0.08%p, 95% 구간
−7.82~+7.66%p였다. 유형 추정 개선은 확인됐으며 승점 기준은
충족하지 못해 기존 모델을 유지했다.

저비용 하수인에만 해당 증거를 부여한 후보는 개발 신규 1,232경기,
유효 308묶음, 재사용 0, CPU 193.715초였다. 초반 정답은
225/616(36.53%)에서 259/616(42.05%)로, 승점은 +0.32%p였다.
이 규칙을 양쪽에 고정한 다음 비교는 상대 추정이 네 유형에 균등할
때의 공통 대응 성분을 제거하고 확률이 균등 분포에서 벗어난 정도만
전술 점수에 적용한다. 초기 근거가 없는 상태에서 특정 대응 방향을
미리 적용하는 현상을 겨냥한다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/evidence-center-screen.json" 308 "$ledger" evidence-center-screen
```

영웅 공격 증거를 첫 두 턴으로 제한한 후보는 개발 신규 1,232경기,
유효 308묶음, CPU 199.513초, 정답 229/616에서 235/616,
승점 +0.16%p였다. 공통 대응 성분을 제거한 후보는 신규 1,232경기,
유효 308묶음, CPU 230.190초, 정답 양쪽 260/616, 행동 차이
196건 중 최종 점수도 바뀐 경우 15건, 승점 +0.49%p였다.
두 비교 모두 재사용은 0건이었다.

별도 시드로 직업·유형마다 기준 덱 24개를 생성해 카드 출현 빈도를
구했다. 게임 중 상대 카드가 공개될 때만 그 빈도로 상대 유형
확률을 갱신한다. 실제 상대 덱의 목록·순서·유형 라벨은 AI에
전달하지 않는다. 개발 검증은 신규 1,232경기, 유효 308묶음,
재사용 0, CPU 177.888초에서 정답 234/616(37.99%)에서
401/616(65.10%)로 개선됐으나, 최종 승점 +0.24%p였다.
같은 덱 생성기의 유형을 알아보는 결과이므로, 독립 검증에서는
상대 덱에서 카드 종류와 비용대를 유지하며 세 장씩 바꾼다.
별도 두 번째 실험은 이 분류기를 양쪽에 고정해 확신 조건의
대응 강도만 바꾼다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/evidence-deck-reference-screen.json" 308 "$ledger" evidence-deck-reference-screen
node apps/cli/adaptive-lab/compare.ts "$private/evidence-deck-reference-holdout.json" 616 "$ledger" evidence-deck-reference-holdout
node apps/cli/adaptive-lab/compare.ts "$private/evidence-deck-reference-holdout.json" 616 "$ledger" evidence-deck-reference-holdout
node apps/cli/adaptive-lab/compare.ts "$private/evidence-deck-confidence-screen.json" 308 "$ledger" evidence-deck-confidence-screen
```

다음 후보는 기준 덱 추정 결과로 대응 가중치를 다시 조정하는 대신
반격 후보 자체를 바꾼다. 상위 두 상대 유형의 확률 차가 20%p 이상일 때
공개 카드 빈도상 가능한 제압 주문 하나를 고르고, 가상의 상대 손패
한 칸에만 놓아 다음 턴 후보에 포함한다. 대조군은 같은 분류기와
공개 하수인 반격만 사용한다. 양쪽 탐색 노드는 16으로 맞췄으며,
실제 비공개 상대 손패·덱·난수에는 접근하지 않는다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/evidence-forecast-screen.json" 308 "$ledger" evidence-forecast-screen
```

기준 덱 분류기를 고정한 상태에서 확신 조건의 대응 강도를 높인
실험은 신규 1,232경기, 유효 308묶음, 재사용 0, CPU 205.053초였다.
강화 조건을 만족한 판단은 5,694회, 초반 정답은 양쪽 420/616,
승점은 0.00%p였다.

응답 점수의 한계를 구분하기 위해 별도의 진단군에만 첫 4턴 동안
시뮬레이션 상대의 유형 라벨을 제공한다. 실제 AI 정책 후보나 채택
검증에서 이 라벨을 제공하지 않는다. 이 비교는 유형을 정확히 안다는
조건에서 현재 대응 점수표가 승점으로 이어지는지를 측정한다. 라벨을
맞히는 평가에는 양쪽에서 원래 계산한 공개 정보 확률을 쓴다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/evidence-oracle-diagnostic.json" 308 "$ledger" evidence-oracle-diagnostic
```

가능한 제압 주문을 가상 반격에 포함한 비교의 개발 결과는 신규
1,232경기, 유효 308묶음, 재사용 0, CPU 314.919초였다. 초반
분류 정답은 양쪽 417/616, 반격 평가 357회 중 순위 변경 51회,
평균 승점 −0.16%p였다.

기준 덱 분류기의 독립 검증은 77조건 유효 1,232묶음, 신규
4,928경기, 재사용 0, CPU 930.362초였다. 매 묶음 상대 덱에서
최대 세 장을 합법적으로 바꾸어 총 3,575슬롯을 교체했다. 초반
정답은 865/2,464(35.11%)에서 1,586/2,464(64.37%)로
+29.26%p였다. 승점 −0.12%p, 95% 구간 −7.86~+7.62%p로
기존 AI를 유지한다. 유형 코드의 재현 범위는 기준 생성 덱을
변형한 연구 환경이다.

다음 비교는 초반 공격의 실제 인과 효과를 확인한다. 두 정책의
덱·시드·자리를 맞추고, 후보 경기의 첫 해당 장면 한 번에만 영웅을
향하던 공격을 같은 하수인의 무손실 하수인 교환으로 바꾼다.
이후 정책은 원래 선택으로 돌아간다. 판정 단계의 자동 채택에는
포함하지 않고 해당 대진만 추려 승점 상승과 하락을 센다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/trade-counterfactual-diagnostic.json" 288 "$ledger" trade-counterfactual-diagnostic
```

정답 유형을 제공한 진단은 신규 1,232경기, 유효 308묶음, 재사용 0,
CPU 232.493초였다. 같은 상태의 상위 행동 차이 58건, 그중 실제 승점
차이 5건, 평균 승점 −0.16%p였다. 이 진단에서도 분류 정보가 올바르다는
조건만으로 현재 대응 점수표의 승점 개선은 확인되지 않았다.

영웅 공격을 안전한 하수인 교환으로 바꾼 진단은 신규 1,152경기,
유효 288묶음, 재사용 0, CPU 149.654초였다. 실제로 첫 선택을
바꾼 46경기 중 3경기는 승점이 올랐고 5경기는 내렸다. 전체 대진
승점 차이는 −0.35%p였다. 다음 진단은 반대로 기존 AI가 고른 첫
안전한 교환을 같은 하수인의 영웅 공격으로 한 번만 바꾼다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/face-counterfactual-diagnostic.json" 288 "$ledger" face-counterfactual-diagnostic
```

반대 방향 진단은 신규 1,152경기, 유효 288묶음, 재사용 0,
CPU 175.277초였다. 안전한 교환을 영웅 공격으로 한 번 바꾼
149건 중 15건은 승점 상승, 20건은 하락이었다. 전체 −0.87%p.
어그로 개발 하위집단에서는 52건 중 9건 상승·6건 하락(+2.08%p),
수비에서는 15건 중 0건 상승·5건 하락이었다. 이 관측으로 어그로만
같은 규칙을 적용하는 후보를 새 시드의 1,152묶음으로 검증한다.

대안 동작이 전혀 일어나지 않은 자리는 두 정책이 동일하게
실행되므로 후보 경기 결과를 대조군에 재사용한다. 재개 전후
같은 시드 8묶음의 승점과 선택 기록을 대조해 일치를 확인했다.
검증 첫 실행은 별도 대조 경기를 실행했고 두 번째 실행은
새 재사용 경로를 사용하므로 신규·재사용 수를 따로 집계한다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/face-aggro-holdout.json" 576 "$ledger" face-aggro-holdout
node apps/cli/adaptive-lab/compare.ts "$private/face-aggro-holdout.json" 576 "$ledger" face-aggro-holdout
```
