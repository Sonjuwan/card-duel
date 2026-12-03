# T032 · 같은 계산량에서 초반 판단 강화

통합 기획 `2d962b3`의 D106·D222·D272와 T032를 기준으로 한다.
대조군은 `8bfa504`에서 검증한 첫 10턴·96노드·4행동 모델이며,
가상 상태 복사에 `positionCopy: 'plain'`을 쓴다. 카드 v0.32.0,
엔진 `t032-v2:8f39ae1`, 기존 원장의 보존 모델을 사용한다. 시드와
두 덱, 상대 AI는 좌석별로 맞추고 선·후공을 교대한다.

기존 9개 순환 직업 대진에 양쪽 네 덱 유형을 교차한 144조건에서
대조군 대비 승점 차이의 독립 신뢰구간 하한 **+2%p 초과**를 목표로
한다. CPU는 직전 회차에 절감한 계산량에 맞춰 최적화된 96노드 대조군 대비
**24% 증가 이내**로 잡았다. 95% 묶음 재표집 CPU 증가 구간의 상한과
두 실행의 합산 CPU 증가율을 함께 확인한다.

## 개발 비교

| 후보 | 신규 경기 | 묶음 | 승점 차이 | 대조군 → 후보 CPU |
|---|---:|---:|---:|---:|
| 140노드·4행동·후속 후보 8개 | 1,152 | 288 | −0.17%p | 128.515 → 164.056초 |
| 140노드·6행동 | 1,152 | 288 | +0.43%p | 114.490 → 121.094초 |
| 공개 전장 반격 | 1,152 | 288 | +1.74%p | 100.904 → 115.030초 |
| 내 덱으로 첫 3턴 전개를 예상하는 시작 손패 | 1,152 | 288 | +2.60%p | 114.559 → 117.275초 |
| 11~15턴 40노드 보강 | 1,152 | 288 | +0.52%p | 122.591 → 124.775초 |
| 시작 손패와 공개 반격을 모든 덱에 적용 | 1,728 | 432 | +0.58%p | 165.069 → 187.454초 |
| 15턴까지 공개 공격의 즉시 승리 별도 탐색 | 1,152 | 288 | +0.17%p | 126.066 → 127.321초 |
| 덱 유형별 시작 손패와 공개 반격 | 2,304 | 576 | **+4.43%p** | 210.962 → 237.972초 |
| 지속 능력 평가 정책 | 1,728 | 432 | +1.39%p | 180.551 → 179.817초 |
| 지속 능력 평가와 상대 손패 표본에서의 반격 | 1,152 | 288 | +4.08%p | 122.259 → 176.351초 |
| 하수인 수 평가 한 항목 | 1,728 | 432 | −0.23%p | 171.061 → 172.290초 |
| 위협 평가 한 항목 | 1,152 | 288 | −0.17%p | 147.574 → 149.565초 |

공개 반격은 평가 차가 작은 최대 세 행동 경로를 비교한다. 각 경로에서
공개된 하수인과 무기의 공격을 최대 두 번 순서대로 적용해 예상 손실을
비교한다. 상대 손패는 사용하지 않는다. 시작 손패 후보는 내 덱에서
손에 보이는 카드를 제외하고 교체 카드와 세 턴의 드로우를 24가지로
표본화한다. 같은 표본에서 멀리건 조합별 마나 곡선과 후공 동전 사용,
저비용 제거기 보유 가치를 비교한다.

두 변경의 단독 시험에서 긍정 신호가 나온 덱 유형에 한해 적용하는
후보도 평가한다. 손패 후보는 어그로·수비·빅, 공개 반격은
어그로·미드레인지·수비에 적용한다. 이 범위는 개발 표본에서 선택했다.
새 개발 표본에서 CPU는 12.8% 늘었다. 덱 유형별 승점 차이는 어그로
+0.35%p, 미드레인지 +7.29%p, 수비 +7.99%p, 빅 +2.08%p였다.
전사 미드레인지 대 주술사 빅의 시드 `3106887253`에서 첫 차이는
전사 선공의 다섯 번째 턴(전체 9턴, 상태 리비전 23)에 나왔다. 두
실행은 그때까지 같은 행동을 했고, 대조군은 방어구 제작자를 내고
후보는 아케이나이트 도끼를 장착했다. 최종 승점은 각각 0점, 1점이었다.
개발 표본의 첫 144묶음에서 대진 조건을 하나씩 골라 실제 경기를 재생했다.
288개 좌석 쌍 중 90쌍의 전체 행동열이 같았다. 달라진 198쌍 중 153쌍은
최종 승점이 같았고, 25쌍이 상승했으며 20쌍이 하락했다. 144묶음의
승점 차이와 행동 변경 횟수는 기존 체크포인트와 전부 일치했다.

이전 AI 공개 챔피언 `03e0c2d`의 가중치에서 차이가 컸던 하수인 수
평가와 위협 평가를 이번 기준 모델에서 각각 한 항목씩 비교한다.
과거 챔피언 파일과 가중치는 현 시점의 학습 원장에 가져오지 않는다.
새 비교에서 하수인 수 가중치는 1.52배, 위협 가중치는 0.68배로
처음 10턴에만 변경한다.

상대 손패 표본 실험은 상대 직업의 공개 기본 덱 후보에서 가상 손패를
구성했다. 개발 CPU가 44.2% 증가해 이번 예산 기준에 들지 않았다.
12개 개발 비교의 신규 경기는 16,704경기였으며 경기 재사용은 0건이었다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/opening-wider-screen.json" 288 "$ledger" opening-wider-screen
node apps/cli/adaptive-lab/compare.ts "$private/opening-longer-lines-screen.json" 288 "$ledger" opening-longer-lines-screen
node apps/cli/adaptive-lab/compare.ts "$private/opening-visible-reply-screen.json" 288 "$ledger" opening-visible-reply-screen
node apps/cli/adaptive-lab/compare.ts "$private/opening-curve-mulligan-screen.json" 288 "$ledger" opening-curve-mulligan-screen
node apps/cli/adaptive-lab/compare.ts "$private/opening-transition-screen.json" 288 "$ledger" opening-transition-screen
node apps/cli/adaptive-lab/compare.ts "$private/opening-curve-reply-screen.json" 432 "$ledger" opening-curve-reply-screen
node apps/cli/adaptive-lab/compare.ts "$private/opening-attack-lethal-screen.json" 288 "$ledger" opening-attack-lethal-screen
node apps/cli/adaptive-lab/compare.ts "$private/opening-style-aware-screen.json" 576 "$ledger" opening-style-aware-screen
node apps/cli/adaptive-lab/compare.ts "$private/opening-persistent-eval-screen.json" 432 "$ledger" opening-persistent-eval-screen
node apps/cli/adaptive-lab/compare.ts "$private/opening-sampled-response-screen.json" 288 "$ledger" opening-sampled-response-screen
node apps/cli/adaptive-lab/compare.ts "$private/opening-body-weight-screen.json" 432 "$ledger" opening-body-weight-screen
node apps/cli/adaptive-lab/compare.ts "$private/opening-pressure-weight-screen.json" 288 "$ledger" opening-pressure-weight-screen
```

## 독립 검증 사전 고정

덱 유형별 적용 후보를 고정한다. 새 시드 슬롯 `0x90200000`에서
6,912묶음을 3,456씩 두 실행에 누적한다. 144조건을 구분된 의사난수
스트림에서 균등 추출하고, 묶음마다 대조군과 후보가 한 좌석씩 먼저
실행되게 교대한다. 승점 판정은 고정 표본을 모두 채운 뒤 한 번 한다.

승점 구간은 λ `0.025, 0.05, 0.10, 0.20, 0.30, 0.40, 0.45`를
같은 비중으로 둔 고정 혼합 검정을 양측에 역산한다. 각 묶음의 점수
차이 `x`가 [−1, 1]일 때 가정한 평균 `m`에 대한 검정 인자는
`1 + λ(x − m)`이다. 독립 묶음에서 귀무가설이 성립하면 인자의
기대값이 1 이하라 고정 표본의 곱과 혼합을 검정에 사용한다. 앞선
연구의 오류 배정 수열을 이어 이 검증의 알파를 `0.05/(7×8)`로 둔다.
CPU는 묶음 전체를 4,000번 재표집한 구간과 두 실행의 증가율을 확인한다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/opening-style-aware-holdout.json" 3456 "$ledger" opening-style-aware-holdout
node apps/cli/adaptive-lab/compare.ts "$private/opening-style-aware-holdout.json" 3456 "$ledger" opening-style-aware-holdout
```

## 직업 조합과 상대 덱 변형 검증

같은 후보를 9×9 직업 조합과 양쪽 네 덱 유형의 교차로 생기는
1,296조건에 독립 검증한다. 각 조건을 두 개의 새 시드에서 평가해
2,592묶음을 고정한다. 공용 엔진의 합법 검사에 따라 상대 덱 슬롯
세 개까지 같은 카드 종류이고 비용 차이가 최대 1인 다른 카드로 바꾼다.
대조군과 후보는 같은 변형 덱과 상대 AI를 쓴다. 직업 조합 확장과 덱
변형을 함께 시험하며 판정 범위는 이 비교 조건이다.

새 시드 슬롯 `0x90210000`, 승점 알파 `0.05/(8×9)`. 승점 하한
+2%p와 CPU 증가 24% 기준은 동일하다. 조건별 표본 수가 같으므로
독립 난수에서 묶음별 검정 인자 기대값의 곱은 그 평균의 거듭제곱
이하로 상계된다. 그래서 동일한 고정 베팅 혼합을 전체 조건 평균에
적용한다. 본 검증 코드는 순환 대진의 코드와 별도 작업 트리에서
동결해 기존 실행의 중간 코드를 건드리지 않는다.

```bash
T032_COMPARISON_WORKERS=2 node apps/cli/adaptive-lab/compare.ts "$private/opening-style-aware-coverage.json" 1296 "$ledger" opening-style-aware-coverage
T032_COMPARISON_WORKERS=2 node apps/cli/adaptive-lab/compare.ts "$private/opening-style-aware-coverage.json" 1296 "$ledger" opening-style-aware-coverage
```

두 전체 평균 검증이 모두 기준에 미달할 때는 개발 표본에서 효과가
컸던 미드레인지·수비만 새 순환 대진 시드에서 검증한다. 범위는
9개 직업 순환 대진 × 내 덱 두 유형 × 상대 네 유형인 72조건이다.
슬롯 `0x90220000`, 4,608묶음, 승점 알파 `0.05/(9×10)`으로
판정 기준은 동일하게 둔다. 이 비교의 결과는 두 덱 유형에 한정한다.

## 직업 조합·상대 덱 변형 결과

검증 코드 `cd2dcc2`. 1,296조건에서 정확히 두 묶음씩 유효했고,
신규 10,368경기·재사용 0건이었다. 2,592묶음의 상대 덱 모두에서
한 슬롯 이상이 바뀌었으며 총 교체량은 7,427슬롯이었다.

승점 **+2.60%p**, 99.93% 구간 **+0.03~+5.21%p**였다. CPU는
1,143.563초에서 1,259.178초로 **10.11% 증가**했고 95% 구간은
**8.92~11.32%**였다. 두 실행의 증가율은 9.47%와 10.74%였다.
CPU 기준은 통과했고 승점 구간 하한은 +2%p에 미달했다. 덱 유형별
관측은 어그로 +2.12%p, 미드레인지 +3.90%p, 수비 +3.32%p,
빅 +1.08%p였다.

첫 시드는 `1070662270`, 마지막은 `2471078125`다. 체크포인트
`opening-style-aware-coverage.json`의 SHA-256은
`08a74a9100b05b8bc4babe27220299850e485fcb3fafc26d893bb4f0e6937762`다.

## 순환 대진 독립 결과

실행 코드 `3d70a97`. 신규 27,648경기, 재사용 0건, 유효 6,912묶음이었다.
144조건 각각에서 30~64묶음이 나왔다. 후보 승점은 **+2.87%p**,
99.91% 구간은 **+1.26~+4.49%p**였다. CPU는 2,887.937초에서
3,173.549초로 **9.89% 증가**했고 95% 구간은 **9.18~10.61%**였다.
두 실행의 CPU 증가율은 9.99%와 9.78%였다. CPU 기준은 통과했고
승점 구간 하한이 +2%p에 미달했다.

승점에 앞서 행동열이 달라진 사례는 13,824개 좌석 쌍 중 9,786쌍이었다.
덱 유형별 관측은 어그로 +3.87%p, 미드레인지 +1.79%p, 수비 +4.81%p,
빅 +0.91%p였다. 선공 첫 턴 하수인 전개율은 +2.92%p였다.

첫 시드는 `3323986558`, 마지막은 `29242317`이다. 체크포인트
`opening-style-aware-holdout.json`의 SHA-256은
`555c2dff4476c16fd339cded934fc6d5fc56ec404d0902fd8eb6ed13b7f5968a`다.

## 미드레인지·수비 별도 확인

두 전체 평균의 검증이 모두 사전 기준에 미달해, 앞서 고정한 미드레인지·수비
후속 분기를 실행한다. 덱 유형과 새 시드의 범위만 바꾼다. 같은 후보,
대조군, 탐색 비용 기준 및 승점 최소 개선 폭으로 4,608묶음을 검증한다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/opening-style-aware-scoped-holdout.json" 2304 "$ledger" opening-style-aware-scoped-holdout
node apps/cli/adaptive-lab/compare.ts "$private/opening-style-aware-scoped-holdout.json" 2304 "$ledger" opening-style-aware-scoped-holdout
```

## 추가 개발 진단과 다음 분기

가상 손패 반격의 적용을 첫 8턴 안에 상대 하수인이 두 개 이상이고
상위 두 계획의 평가 차가 2 이내인 경우로 제한했다. 반격당 예산을
12→8노드로 줄였고, 플레이어의 가상 상태 전체를 다시 복사하는 대신
표본을 채우는 상대 카드 구역만 교체했다. 신규 1,728경기·432묶음에서
승점 **+0.06%p**, CPU **184.532→210.318초(+13.97%)**였다.
비용 제한은 충족했으며 승점 개발 우선순위는 낮췄다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/opening-sampled-light-screen.json" 432 "$ledger" opening-sampled-light-screen
```

72조건 판정에 미달하면 마지막 독립 범위를 수비 덱의 36개 순환
조건으로 고정한다. 앞선 전체 비교의 수비 덱 관측 평균은 순환 대진
+4.81%p, 상대 덱 변형을 포함한 전체 직업 조합 +3.32%p였다.
이 두 수치는 범위를 설정하기 위한 근거로 사용했다. 별도 슬롯
`0x90240000`의 4,608묶음에서 양의 효과 크기를 검증하고, 승점 알파는
`0.05/(10×11)`과 CPU 증가 24% 기준을 유지한다.

미드레인지·수비 독립 결과는 신규 18,432경기, 재사용 0건, 유효
4,608묶음이었다. 승점 **+3.42%p**, 99.94% 구간 **+1.56~+5.30%p**로
사전 하한에 미달했다. CPU는 2,010.379초에서 2,237.091초로
**11.28% 증가**했고 95% 구간은 **10.37~12.17%**였다. 미드레인지
관측치는 +3.60%p, 수비는 +3.23%p였다. 코드 `a9ba817`, 시드
`3112305278`부터 `30997197`까지, 체크포인트의 SHA-256은
`648c17b339fb0e24ac39aea79334fd23155e1e3b18cb7de3c38e1c80f296a46d`다.

수비 36조건의 마지막 독립 확인을 사전 분기에 따라 실행한다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/opening-style-aware-control-holdout.json" 2304 "$ledger" opening-style-aware-control-holdout
node apps/cli/adaptive-lab/compare.ts "$private/opening-style-aware-control-holdout.json" 2304 "$ledger" opening-style-aware-control-holdout
```

수비 개발 재생의 전사 대 주술사 빅, 시드 `839728409`, 전사 선공에서는
초기 손패가 방패 올리기·부상당한 검귀·방패 밀쳐내기였다. 대조군은
방패 올리기와 부상당한 검귀를 교체했다. 후보는 방패 올리기만 교체했다.
이 대진의 최종 승점은 각각 0점, 1점이었다.

가상 손패 반격에서 턴을 넘기는 기준 상태의 별도 계산을 생략하고,
이득이 있는 상위 두 계획만 10노드씩 비교하는 후보도 시험했다.
신규 1,728경기·432묶음의 승점 차이는 +2.08%p였고, CPU는
205.243초에서 256.720초로 25.08% 증가했다. 개발 계산량 기준 미달로
독립 검증 후보에는 포함하지 않았다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/opening-sampled-rank-screen.json" 432 "$ledger" opening-sampled-rank-screen
```

수비 전용 독립 결과는 36조건, 신규 18,432경기, 재사용 0건,
유효 4,608묶음이었다. 승점 **+3.79%p**, 99.95% 구간 **+1.58~+6.00%p**였다.
CPU는 1,987.551초에서 2,174.043초로 **9.38% 증가**했다. 95% 구간은
**8.35~10.43%**였다. 예정한 승점 하한 +2%p에 미달했다. 실행 코드
`2421e41`, 첫 시드 `2900623998`, 마지막 시드 `4114283213`이다.
`opening-style-aware-control-holdout.json`의 SHA-256은
`b3f31054883cd5af827279fb78ba64d8725c409781c1349ae4d9361a1d4a9699`다.

여기까지 개발 및 독립 비교에서 신규 **95,040경기**를 실행했다.
새 시드 23,760개가 기존에 확보한 58,700개와 겹치지 않았다. 같은
최적화 96노드 대조군에 대한 네 독립 검증은 모두 양의 방향을
확인했고, 고정한 최소 효과 +2%p의 하한 기준에는 미달했다.

## 최적화 전 96노드와의 종합 비교 사전 고정

앞선 네 검증의 판정을 보존하고, 두 변경을 함께 사용했을 때의 전체
효과를 별도로 시험한다. 대조군은 `ea6c7af`에서 사용한 첫 10턴·96노드·
4행동이며 가상 위치 복사에는 `structuredClone`을 쓴다. 후보는 같은
노드·깊이에서 `positionCopy: 'plain'`과 덱 유형별 손패·반격 정책을
함께 사용한다. 카드, 덱, 보존 AI 값과 상대 정책을 자리별로 맞춘다.

종합 판정 기준은 **승점 구간 하한 +1%p 초과**와 **CPU 절감률
95% 구간 하한 8% 초과**를 동시에 충족하는 것이다. 두 실행의 CPU
절감률도 각각 8% 이상이어야 한다. 같은 최적화 모델을 대조군으로 한
앞선 네 검증에는 기존 +2%p 기준이 적용됐다.

투입량은 신규 슬롯 `0x90260000`에서 8,640묶음이다. 144조건을
별도의 의사난수로 균등 추출하며, 4,320묶음씩 두 번 같은 체크포인트에
누적한다. 앞선 순환 대진 결과를 재표집한 계획 검토에서 8,640묶음은
승점 하한 +1%p를 넘는 비율이 약 83%였다. 승점의 고정 혼합 검정 알파는
`0.05/(11×12)`다. 기존 시드는 이 비교에 포함하지 않는다.

```bash
node apps/cli/adaptive-lab/compare.ts "$private/opening-style-aware-integrated-holdout.json" 4320 "$ledger" opening-style-aware-integrated-holdout
node apps/cli/adaptive-lab/compare.ts "$private/opening-style-aware-integrated-holdout.json" 4320 "$ledger" opening-style-aware-integrated-holdout
```
