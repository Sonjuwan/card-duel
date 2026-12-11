# I263 · 승인 카드풀 AI 연구

기준은 `780041c`의 작업 지시서와 D396·D407·D409·D414다. 시작 기획은 `ba9ed29`, 기존 후보는 `8ba2f19`, 연구 코드와 집계를 확인한 커밋은 `eefaa7f`다. 최신 대조 `bf3a7a2`의 D416은 빅덱·콤보덱 설계 기준을 추가했다. 해당 결정에 따른 신규 장면은 T159에서 이어간다. 공개판 확인값 v0.404.1·카드 v0.35.0, Pages `74d1857`이다. 연구기는 승인 v0.36.0을 사용한다. [연구 기록과 실행 명령](https://github.com/Sonjuwan/card-duel/blob/eefaa7f000a8addf6537f4c3a787c87ed3502e25/docs/research/2026-12-10-approved-pool.md)

| 작업 | 구현·확인 | 미검증·승격 |
| --- | --- | --- |
| T139·T151 | 새 카드풀의 A와 B/C/D, 별도 개발 파일럿, 544경기 독립 대진, CPU·저점·상성 비교를 실행했다. 544경기 완주. | 저점 21묶음, 상성당 4묶음으로 사전 요구량에 미달했다. 장면별 블라인드 허용 수 전수와 실제 사용자 기기 지연이 남았다. A 유지. |
| T140 | 연구 프로그램 1.0.1과 배포 ZIP. Windows 호스팅에서 최신판 조회, 패키지 적용, 실행 중 저장 중지·재개, 변조 거부 및 롤백 검사를 통과했다. | 사용자 실물 기기 및 장시간 동작은 미확인. |
| T153 | B 역할·멀리건과 C 드로우 표본화를 분리했다. 고정 정책 덱 시험 64경기와 교차 시험 128경기를 실행했다. | 교차 상호작용 관측치 +21.88%p는 덱 특화 후보로만 보존한다. 판정·승격 대기. |
| T157 | 승인 403종·정의 632종, D412 엔진 판정, D413의 135덱·270경기를 확인했다. 동일 버전의 비용·효과·생성물·추가·퇴역 변경과 원장 분리, 이전 풀 복귀를 확인했다. 승계 덱 두 개를 새 풀에서 64경기로 재측정했다. | 승계 덱 일곱 개는 원본을 보존하고 재편성 대기로 표시했다. 새 공식 패치와 다른 엔진 조합의 실제 이용은 추적 중이다. |

독립 승점 차이는 B−A −1.47%p, C−A −2.21%p, D−B +1.47%p, D−C +2.21%p였다. 전체 일곱 비교 신규 1,230경기, 재사용 0. 완료 독립 파일을 다시 열었을 때 신규 0, 기저장 544경기였다. 연구 쪽 엔진·관련 회귀 654개, 타입 검사, 통합 기획 검사와 D414 개별 승인 스냅샷 검사를 통과했다. 범용 `--candidate` 게이트는 공개 카드 전체 정의의 기존 승인 형식을 검사하므로 D414 연구 후보 대조는 별도 명령으로 수행한다. [수치와 시드](https://github.com/Sonjuwan/card-duel/blob/eefaa7f000a8addf6537f4c3a787c87ed3502e25/docs/research/2026-12-10-approved-pool-results.json)

[프로그램 1.0.1 ZIP](https://raw.githubusercontent.com/Sonjuwan/card-duel/eefaa7f000a8addf6537f4c3a787c87ed3502e25/research-channel/Wayrune-AI-Research-1.0.1.zip) · [최신 버전과 체크섬](https://github.com/Sonjuwan/card-duel/blob/codex/ai-approved-pool-dec10/research-channel/latest.json) · [Windows 호스팅 증거](https://github.com/Sonjuwan/card-duel/actions/runs/48578967852)

## 12-11 추가 독립 검증

네 패널에서 승인 v0.36.0의 같은 403종, 36노드, 동일 상대 정책과 선후공 교대를 사용했다. 신규 2,048경기와 저장 경기 128경기를 확인했다. 표준 2,048경기·256묶음과 별도 미라클 128경기·16묶음을 모두 완주했다. 저점 82묶음, 표준 상성별 16묶음으로 I263의 기존 표본 부족을 해소했다. 현행 공개 v0.405.0·기본 카드 v0.35.0·지역 v0.36.0은 I265를 참조한다. [연구 결과](https://github.com/Sonjuwan/card-duel/blob/48bd76e37b6b2013327372f0493a3b35374fa361/docs/research/2026-12-11-approved-pool-coverage.md)

표준 승점 차이는 B−A −1.17%p, C−A −0.39%p, D−A −0.98%p로 모두 95% 구간에 0을 포함했다. B의 저점 차이 +17.07%p에도 0이 포함됐다. 승격은 보류하고 A를 유지한다. 병렬 Linux p95는 기준 A도 50ms를 넘었다. 실제 사용자 기기 지연과 장면 전수 확인은 남았다. [집계와 해시](https://github.com/Sonjuwan/card-duel/blob/48bd76e37b6b2013327372f0493a3b35374fa361/docs/research/2026-12-11-approved-pool-coverage-results.json)

매시간 회차에서 한 실험이 끝나면 원장과 다음 재개 위치를 확인하고 같은 회차에 이어질 실험을 시작한다. 드로우 예산, 멀리건·전투 중 카드 평가 분리, 저점 출발 조건부 정책을 각자 고정한 새 시드로 시험한다. 프로그램 1.0.1과 공식 정책 적용은 기존 기록을 따른다. [연구 저장과 재개](https://github.com/Sonjuwan/card-duel/blob/48bd76e37b6b2013327372f0493a3b35374fa361/docs/research/AI-RESEARCH-OPERATIONS.md)

## 12-11 9직업 및 D417 패치 후속

v0.36.0의 9직업 Q 예선은 저장된 182경기와 신규 394경기를 합해 576경기를 완주했다. Q−A +1.04%p(95% 근사 −1.00~+3.08%p)에서 승격을 보류했다. R 예선 신규 864경기는 R−Q 0.00%p였다. S 예선 신규 864경기는 S−Q −0.35%p, V 예선 신규 576경기는 V−A +0.52%p였다. 고정 판정 기준을 통과한 후보가 없어 A를 유지한다. [Q](https://github.com/Sonjuwan/card-duel/blob/3292400ab0aebfffc2ae51b3c84adf14a3647672/docs/research/2026-12-11-opening-nine-class-transfer.md) · [R](https://github.com/Sonjuwan/card-duel/blob/1ff773fe927800b5a29e89326b5107699f4a9605/docs/research/2026-12-11-opening-early-tempo.md) · [S](https://github.com/Sonjuwan/card-duel/blob/9e347636a4b607e6a913d3d6265f3fe78c3c92fe/docs/research/2026-12-11-opening-draw-odds.md) · [V](https://github.com/Sonjuwan/card-duel/blob/a2ab6ab/docs/research/2026-12-11-early-search-budget.md)

정식 v0.406.0 소스의 D417 전투 규칙과 새 모험 카드 v0.38.0을 연구 브랜치에서 선택했다. 승인 수집 403종을 유지하고 토템의 힘·어둠의 화살 및 비수집 불꽃 토템을 실제 엔진에서 확인했다. 역할 403종을 다시 계산했고, 정책·가설·장면·덱의 출처를 승계했다. 승계 덱은 2개 유효, 7개 재편성 대기다. 신규 A 136경기에서 135경기가 완주했다. v0.36.0의 경기와 승계 원본은 유지한다. [D417 기준선과 파일 해시](https://github.com/Sonjuwan/card-duel/blob/d8e77d9d66648e0ec42d5a7715f8696879b9811d/docs/research/2026-12-11-d417-patch-baseline.md)

v0.38.0 A/B/C/D는 신규 544경기를 완주했다. 표준 64묶음에서 B−A +0.78%p, C−A 0.00%p, D−A +1.56%p였다. 같은 CPU에서 D−A는 0.00%p였고, 저점과 상성별 표본 요건은 충족하지 못했다. A를 유지한다. [D417 네 정책 비교](https://github.com/Sonjuwan/card-duel/blob/3cfefa5fb985cad9cc3e24551edee3d310fd912f/docs/research/2026-12-11-d417-patch-baseline.md#a-b-c-d-예선-완료)

v0.38.0의 9직업 A/Q 신규 576경기도 완주했다. Q−A −0.35%p(95% 근사 −2.81~+2.11%p), 저점 53묶음 −0.94%p였다. 이 환경에서 이전의 상승이 재현되지 않아 A를 유지한다. 별도로 동일한 v0.38.0 조건에서 표준 256묶음과 미라클 16묶음을 고정한 네 패널 실행을 시작했다. [9직업 이전 검증](https://github.com/Sonjuwan/card-duel/blob/14aa8c56ad8f7d06c6dcb42d745fe249a7299e68/docs/research/2026-12-11-d417-opening-transfer.md) · [현재 네 패널](https://github.com/Sonjuwan/card-duel/blob/1ebc9db53956f69f0302f1db145a5d27995c7eba/docs/research/2026-12-11-d417-policy-coverage.md)

## 12-11 D417 범위 확대

승인 v0.38.0에서 네 정책의 신규 2,176경기를 완주했다. 표준 256묶음·저점 69묶음·16상성 각각 16묶음으로 앞선 표본 부족을 보완했다. B−A −0.39%p, C−A +0.98%p, D−A +0.39%p였고, 승격 기준인 +2%p 초과 하한을 달성한 후보는 없었다. 128경기의 별도 미라클은 표준에 합산하지 않았다. [집계, 파일 해시와 기준](https://github.com/Sonjuwan/card-duel/blob/37b1497/docs/research/2026-12-11-d417-policy-coverage.md)

I267에서 이미 확인한 D421을 같은 승인 풀의 별도 정책으로 켠 대진을 시작했다. 정식 D421의 동작과 신규 정책의 승격을 따로 추적한다. [D421 연구](https://github.com/Sonjuwan/card-duel/blob/codex/ai-d421-end-turn-study/docs/research/2026-12-11-d421-end-turn-study.md)

## 12-11 D421 후속

정식 v0.407.0에서 확인한 D421을 연구 비교에 선택 적용했다. 승인 v0.38.0에서 A/P 576경기의 P−A는 +0.69%p였다. D421을 공통 적용한 새 1,152경기에서 B−A −3.13%p, C−A −1.04%p, D−A −4.17%p였다. D421을 적용한 A를 유지한다. 정식 소스와 연구 정책은 레벨 1·15·25의 선택 순위 528건에서 일치했다. [A/P 및 공통 연구](https://github.com/Sonjuwan/card-duel/blob/592e9bb/docs/research/2026-12-11-d421-end-turn-study.md)

미라클의 드로우 표본 대상을 인스턴스당 하나로 제한한 F는 768경기에서 고정 미라클 F−C +4.69%p였다. 사전 +5%p 조건에 미달했고, F−A는 −0.78%p였다. 임시 마나를 보존하는 후보 G는 새 576경기에서 G−P +0.69%p로 개선 기준을 충족하지 못했다. [F 결과](https://github.com/Sonjuwan/card-duel/blob/8afa9cb/docs/research/2026-12-11-d421-draw-target-limit.md) · [G 결과](https://github.com/Sonjuwan/card-duel/blob/8199281/docs/research/2026-12-11-d421-temporary-mana.md)

드로우 후속 점수와 일반 탐색 수순을 함께 살린 후보 H의 1,024경기에서 미라클 H−F는 −1.56%p(95% 근사 −6.89~+3.77%p), 표준 H−A는 0.00%p였다. 개선을 입증하지 못했다. [수순 보존 결과](https://github.com/Sonjuwan/card-duel/blob/c21f0b2d5828ae2ef8fbc65d21df2c1cf62c374f/docs/research/2026-12-11-d421-draw-continuation.md)

같은 덱과 시드로 턴 종료·드로우만 바꾼 1,152경기에서 상호작용 +0.35%p(95% 근사 −0.83~+1.53%p)는 사전 기준에 미달했다. 초반 36·72노드 비교 576경기는 303경기를 정상 저장하고 이어서 273경기를 완료했다. W−P는 표준 +1.04%p(−2.08~+4.17%p), CPU +8.31%였다. 저점 57묶음에서 관측된 +7.02%p는 정확 양측 부호검정 p=0.125였다. 이 관측으로 저점에서만 노드를 늘린 후보의 새 독립 대진 2,304경기를 시작했다. [교차 대진](https://github.com/Sonjuwan/card-duel/blob/670ba6f/docs/research/2026-12-11-d421-draw-cross.md) · [노드 비교](https://github.com/Sonjuwan/card-duel/blob/8b980d0/docs/research/2026-12-11-d421-opening-depth.md) · [후속 비교](https://github.com/Sonjuwan/card-duel/blob/ba9077b/docs/research/2026-12-11-d421-low-floor-depth.md)

저점 한정 탐색의 2,304경기가 완료됐다. 신규 1,717경기와 앞서 저장한 587경기로 표준 Y−P +0.26%p, 저점 +1.12%p(p=0.804)를 관측했다. 유효 저점 178묶음으로 사전 180묶음 조건에 미달했고, 승점 크기와 검정도 개선을 뒷받침하지 않았다. 기준 P를 유지한다. 공개 전장 정리 후보 K의 별도 새 대진은 03:25:47 KST에 실제 시작했다. [저점 결과](https://github.com/Sonjuwan/card-duel/blob/ed1aac3/docs/research/2026-12-11-d421-low-floor-depth.md) · [K 사전 기준과 개발 재생](https://github.com/Sonjuwan/card-duel/blob/f1c39e3/docs/research/2026-12-11-d421-visible-clear.md)

전장 정리 K의 독립 1,728경기에서 통제 노출 +11.89%p(95% 근사 +7.98~+15.81%p)로 사전 기준을 충족했다. 자연 대진은 +0.69%p(−1.86~+3.25%p)로 효과를 입증하지 못했다. K를 좁은 범위에서 후속 후보로 보존하고 자연 노출을 별도 사전 고정한다. 임시 공격력 J는 03:47:54 KST부터 별도 원장에서 실행 중이다. [전장 정리 결과](https://github.com/Sonjuwan/card-duel/blob/dbb7379/docs/research/2026-12-11-d421-visible-clear.md) · [임시 공격력 대진](https://github.com/Sonjuwan/card-duel/blob/4ebb0e2/docs/research/2026-12-11-d421-temporary-attack-value.md)

임시 공격력 J의 독립 1,728경기는 04:19:08 KST에 완료했다. 이번 회차 신규 1,059경기와 기존 669경기로 표준 +0.12%p(95% 근사 −0.64~+0.87%p), 저점 −0.70%p를 관측했다. 효과 크기와 통계 기준에 미달해 P를 유지한다. 전장 정리 K의 자연 노출 독립 확인 네 패널 9,216경기를 04:19:10 KST에 시작했다. [J 연구 기록](https://github.com/Sonjuwan/card-duel/blob/codex/ai-d421-temporary-attack-value/docs/research/2026-12-11-d421-temporary-attack-value.md) · [K 자연 노출 사전 기준](https://github.com/Sonjuwan/card-duel/blob/3244ad7/docs/research/2026-12-11-d421-natural-clear-confirmation.md)

05:13:33 KST에 전장 정리 K의 자연 노출 네 패널을 9,216경기로 완주했다. 앞서 저장한 7,926경기와 이번 신규 1,290경기를 검산했다. K−P는 실제 노출 919묶음에서 +10.50%p(95% 근사 +7.72~+13.28%p), 표준 2,304묶음에서 +2.60%p(+1.90~+3.31%p), 동일 CPU 표준 +2.62%p였다. CPU 증가 +0.59%, p95 24.88ms로 사전 기준을 통과했다. K를 연구 후보로 보존했고 공식 승격은 대기한다. 공개 연속 공격 방어 X의 독립 대진 1,728경기는 05:13:35 KST에 실제 시작했다. [K 자연 노출 완료](https://github.com/Sonjuwan/card-duel/blob/89683f7/docs/research/2026-12-11-d421-natural-clear-confirmation.md) · [X 사전 기준](https://github.com/Sonjuwan/card-duel/blob/8aa0b0f/docs/research/2026-12-11-d421-visible-reply-defense.md)

완료한 K의 실제 플레이를 재생해 전장 정리 직전 재검사와 강화 후 공격 수순에서 각각 반복되는 선택 문제를 확인했다. 재검사 후보 N은 05:21:30 KST, 강화 후 공격 후보 T는 05:32:59.853 KST부터 K와 동일 조건의 독립 3,456경기를 각각 시작했다. 두 후보는 서로 다른 시드를 쓰고 효과가 독립 검증되지 않은 상태다. [N 사전 기준](https://github.com/Sonjuwan/card-duel/blob/b90d588/docs/research/2026-12-11-d421-clear-fallback.md) · [T 사전 기준](https://github.com/Sonjuwan/card-duel/blob/8edfc33/docs/research/2026-12-11-d421-clear-setup.md)

05:43:59.645 KST에 공개 연속 공격 방어 X의 신규 1,728경기를 완료했다. 유효 432묶음의 전체 X−P는 +0.46%p(95% 근사 −0.09~+1.02%p, p=0.219)였고 사전 개선 기준에 미달했다. K는 독립 검증된 연구 후보, N·T는 별도 검증 중이다. [X 집계와 실제 재생](https://github.com/Sonjuwan/card-duel/blob/978e2e3/docs/research/2026-12-11-d421-visible-reply-defense.md)

06:18:11.104 KST에 N, 06:22:06.784 KST에 T의 독립 3,456경기를 각각 완료했다. 실제 노출은 N 354묶음, T 359묶음으로 두 정책 모두 K 대비 0.00%p였다. 전체 864묶음의 차이도 각각 0.00%p였다. K를 유지한다. [N 결과](https://github.com/Sonjuwan/card-duel/blob/1226869/docs/research/2026-12-11-d421-clear-fallback.md) · [T 결과](https://github.com/Sonjuwan/card-duel/blob/b72549c/docs/research/2026-12-11-d421-clear-setup.md)

K의 별도 적용 범위를 확인하는 전설 연구 덱 변형 독립 1,728경기를 06:18:12.745 KST, 초반 72노드 고정 상대 독립 1,728경기를 06:22:10.567 KST에 시작했다. 각각 다른 계획의 승인 v0.38.0 403종과 D421을 사용한다. [전설 덱 변형](https://github.com/Sonjuwan/card-duel/blob/8c6bcf4/docs/research/2026-12-11-d421-legendary-clear-transfer.md) · [72노드 상대](https://github.com/Sonjuwan/card-duel/blob/8964f65/docs/research/2026-12-11-d421-depth-opponent-transfer.md)

전설 덱 변형은 신규 1,728경기(432묶음)에서 실제 노출 345묶음 +10.36%p(95% 근사 +6.11~+14.61%p), 전체 +5.50%p, 동일 CPU 전체 +5.18%p였다. 초반 72노드 상대는 신규 1,728경기(432묶음)에서 실제 노출 172묶음 +6.10%p(95% 근사 +0.10~+12.11%p), 전체 +1.91%p, 동일 CPU 전체 +1.94%p였다. 두 대진 모두 사전 기준을 충족해 K의 연구 적용 근거로 보존한다. [전설 변형 결과](https://github.com/Sonjuwan/card-duel/blob/7810e9c/docs/research/2026-12-11-d421-legendary-clear-transfer.md) · [72노드 상대 결과](https://github.com/Sonjuwan/card-duel/blob/8084ace/docs/research/2026-12-11-d421-depth-opponent-transfer.md)

07:10:00.942 KST에 Trade 독립 1,728경기를 완료했다. 기존 1,382경기와 신규 346경기, 유효 432묶음에서 Trade−K는 −0.12%p(95% 근사 −0.34~+0.11%p, p=1.000)였다. 실제 7좌석 중 상승 0·동일 6·하락 1로 K를 유지한다. 완료한 K의 대진을 9직업으로 다시 집계했으며, 하위 성적의 원인을 확인하는 탐색적 진단에 사용한다. [Trade 결과](https://github.com/Sonjuwan/card-duel/blob/87354c2/docs/research/2026-12-11-d421-protective-trade.md) · [9직업 집계](https://github.com/Sonjuwan/card-duel/blob/0fcae09/docs/research/2026-12-11-d421-clear-class-coverage.md)

07:24:57.081 KST에 Pair 독립 1,728경기를 완료했다. 기존 132경기와 신규 1,596경기, 실제 노출 359묶음과 전체 432묶음에서 각각 0.00%p였다. 변경 14좌석 중 상승 2·동일 10·하락 2로 K를 유지한다. 07:25:37.240 KST에 상대 D 고정 K/P 1,728경기, 07:32:47.119 KST에 Reach/K 3,456경기를 시작했다. Reach는 공개 상태의 현재 턴 확정 공격을 보존한다. 반복 관측한 다섯 패배가 수정 후 재생에서 승리했고, 별도 신규 개발 256경기의 승점 차이는 0이었다. 두 독립 대진의 판정은 진행 중이다. [Pair 결과](https://github.com/Sonjuwan/card-duel/blob/2d6d66a/docs/research/2026-12-11-d421-paired-clear.md) · [고정 상대 D](https://github.com/Sonjuwan/card-duel/blob/575a1eb/docs/research/2026-12-11-d421-role-draw-opponent-transfer.md) · [Reach 검증 계획](https://github.com/Sonjuwan/card-duel/blob/09c34d8/docs/research/2026-12-11-d421-confirmed-face-reach.md)

고정 D 상대는 07:49:55.692 KST에 신규 1,728경기를 완료했다. K−P는 실제 노출 191묶음 +8.64%p(95% 근사 +2.61~+14.67%p), 전체 432묶음 +2.66%p(+1.13~+4.20%p), 동일 CPU 전체 +2.67%p였다. 검증 범위에서 K는 사전 기준을 통과해 연구 후보로 보존한다. [상대 D 결과 및 실제 재생](https://github.com/Sonjuwan/card-duel/blob/66495bf/docs/research/2026-12-11-d421-role-draw-opponent-transfer.md)

Reach는 08:18:23.319 KST에 3,456경기를 완료했다. 신규 1,665경기와 재사용 1,791경기다. 전체 864묶음에서 Reach−K +0.17%p(95% 근사 -0.02%p ~ +0.37%p, 정확 부호 검정 p=0.25)로 사전 기준에 미달해 K를 유지한다. [독립 집계와 실제 재생](https://github.com/Sonjuwan/card-duel/blob/6bcfcb61ae6b8afcdcb40c0b22f28c19cc47f1b2/docs/research/2026-12-11-d421-confirmed-face-reach.md)

어그로 덱·판단 교차 검증은 08:18:47.377 KST에 실제 시작했다. 코드 `ac21961`, 기점 `125308127`, 원장 `d421-aggro-tempo-cross-125308127.jsonl`, 계획 `8d6173d70b24b23c0be31b8d05c0b3e0c27b1c2be75776f137290b6b4b4a5a7a`다. 3,456경기의 첫 키와 고정 덱·카탈로그·편성 경로를 확인했다. [사전 기준](https://github.com/Sonjuwan/card-duel/blob/ac21961/docs/research/2026-12-11-d421-aggro-tempo-cross-holdout.md)

고정 전설형 상대의 어그로 개발 1,152경기에서 멀리건에만 B를 사용했을 때 P 대비 +4.17%p(95% 근사 −2.11~+10.44%p), 전투에만 사용했을 때 −0.35%p였다. 저비용 하수인 보존을 더한 개발안은 P 대비 0.00%p였다. 멀리건만 바꾼 독립 검증은 08:42:52.301 KST에 실제 시작했다. 코드 `1765159`, 기점 `146708423`, 승인 403종, 756묶음, 총 3,024경기다. 개발 결과와 별도로 판정하며 공식 정책과 승격 상태에는 연구 결과를 적용하지 않았다. [개발 결과](https://github.com/Sonjuwan/card-duel/blob/de41e62/docs/research/2026-12-11-d421-aggro-opening-and-tempo-development.md) · [독립 검증 계획](https://github.com/Sonjuwan/card-duel/blob/1765159/docs/research/2026-12-11-d421-aggro-opening-holdout.md)

어그로 덱·판단 교차 독립 대진은 08:56:18.307 KST에 3,456경기를 완료했다. P 고정 덱 효과는 432묶음 +1.45%p(95% 근사 -0.30%p~+3.19%p), 원래 덱의 B−P는 +5.32%p였다. 교체 덱은 사전 기준에 미달해 기존 덱을 유지한다. [독립 집계와 실제 재생](https://github.com/Sonjuwan/card-duel/blob/8fe6768ae81100c138fb606dd35724fe327733a7/docs/research/2026-12-11-d421-aggro-tempo-cross-holdout.md)

B 멀리건 독립 대진은 09:23:56.821 KST에 3,024경기를 완료했다. 신규 1,712경기와 재사용 1,312경기다. BM−P는 유효 756묶음 +2.45%p(95% 근사 −0.01%p~+4.91%p)로 사전 기준을 충족하지 못해 전설형 상대에서 연구 기준 P를 유지한다. 전체 판정과 별도로 승점 상승·하락·동일의 실제 멀리건 수순을 다시 검산했다. [독립 결과와 재생](https://github.com/Sonjuwan/card-duel/blob/09d17b75475ff2225555231f2797f87a4227a58e/docs/research/2026-12-11-d421-aggro-opening-holdout.md#독립-검증-완료)

전설형 상대의 완주와 실제 재생을 확인한 뒤, 09:24:18.555 KST에 새 시드 `157006631`으로 상대 유형 확장 3,024경기를 시작했다. 공격형·시너지형·컨트롤형의 새 756묶음을 사전 기준으로 판정한다. 기존 전설형·개발 원장은 별도로 유지한다. [확장 대진의 고정 조건과 근거](https://github.com/Sonjuwan/card-duel/blob/a9e3f37/docs/research/2026-12-11-d421-aggro-opening-other-styles-holdout.md)

처음 전설형 대진의 직업별 기술 집계에서 주술사 84묶음 +10.71%p가 관측됐다. 독립 판정을 새로 하도록 겹치지 않는 주술사 어그로 덱·시드 288묶음을 동결했으며, 09:32:56.591 KST에 기점 `167208973`으로 1,152경기를 실제 시작했다. 정식 정책 승격에 적용하지 않은 연구 대진이다. [범위·검정 기준·복구](https://github.com/Sonjuwan/card-duel/blob/393e245/docs/research/2026-12-11-d421-shaman-opening-confirmation.md)

주술사 어그로 독립 대진은 09:48:45.205 KST에 1,152경기를 완료했다. 유효 288묶음의 BM−P는 −1.91%p(95% 근사 −6.09%p~+2.27%p)이며 사전 기준에 미달해 연구 기준 P를 유지한다. 이전의 9직업 기술 집계와 경기·시드를 합치지 않았다. [완료 결과와 실제 재생](https://github.com/Sonjuwan/card-duel/blob/0aca7014e6327550c17bded9207609976f6b84f9/docs/research/2026-12-11-d421-shaman-opening-confirmation.md#독립-검증-완료)

B 멀리건 상대 유형 확장 독립 대진은 10:11:34.934 KST에 3,024경기를 완료했다. 유효 756묶음의 BM−P는 +1.75%p(95% 근사 −0.76%p~+4.26%p)이며 사전 기준에 미달해 연구 기준 P를 유지한다. 이전의 9직업 기술 집계와 경기·시드를 합치지 않았다. [완료 결과와 실제 재생](https://github.com/Sonjuwan/card-duel/blob/b07f6c1c650e0828e30f4d4bfc1b7bb5a2955c28/docs/research/2026-12-11-d421-aggro-opening-other-styles-holdout.md#독립-검증-완료)

RC의 초반 첫 행동별 탐색 배정 독립 대진을 11:02:55.177 KST에 2,739번째부터 재개했다. 11:12:24.495 KST에 신규 718경기와 재사용 2,738경기로 3,456경기를 완료했다. 유효 864묶음 RC−P는 −1.68%p(95% 근사 −3.01~−0.34%p), 같은 CPU에서도 −1.68%p였다. 기준 P를 유지한다. 네 상대 유형에서 상승·하락·동일을 각각 재생했고, 실험과 개발 시드를 합치지 않았다. [완료한 집계와 실제 플레이](https://github.com/Sonjuwan/card-duel/blob/1015345/docs/research/2026-12-11-d421-opening-root-coverage.md#독립-검증-완료)

역할만 쓰는 고정 B와 드로우만 표본화하는 고정 C 상대의 1,728경기씩을 각각 11:46:45.662·11:50:01.323 KST에 완료했다. 노출 K−P는 B +7.99%p, C +8.75%p였으며 두 독립 대진의 사전 기준을 각각 충족했다. 두 대진의 다른 실제 54장면에서 공개 정리의 효과를 보존한 카드 ID 교체를 검산했다. [판정·실제 수순·대조군](https://github.com/Sonjuwan/card-duel/blob/f5de504/docs/research/2026-12-11-d421-clear-factor-opponents.md)

고정 K 상대는 12:03:01.996 KST에 1,394번째 경기부터 재개했다. 12:07:33.691 KST에 신규 335경기와 앞서 저장한 1,393경기로 독립 1,728경기를 완료했다. 실제 노출 176묶음 K−P +7.10%p(95% 근사 +0.65~+13.55%p), 전체 +2.20%p(+0.56~+3.84%p)로 사전 기준을 충족했다. 승점의 상승·하락·동일을 재생했고 별도의 27장면에서 효과가 같은 카드의 이름과 ID를 바꾸어도 첫 선택이 같음을 확인했다. [동결 조건과 판정](https://github.com/Sonjuwan/card-duel/blob/da458fd/docs/research/2026-12-11-d421-clear-mirror-opponent.md#고정-k-상대-독립-결과)

같은 승인 카드풀에서 양쪽 덱의 하수인 세 장씩을 교체한 고정 C 대진은 12:42:50.449 KST에 신규 1,728경기를 완료했다. 새 고유 편성 788개와 새 시드 432개를 사용했다. K−P는 실제 노출 175묶음 +6.57%p, 전체 +1.97%p, 같은 CPU 전체 +1.98%p로 사전 기준을 충족했다. 기준 P와 공식 챔피언은 유지하고 K를 연구 후보로 보존한다. [교체 방식, 불확실성과 재생](https://github.com/Sonjuwan/card-duel/blob/443364c/docs/research/2026-12-11-d421-clear-altered-decks.md#독립-검증-완료)

확정 자기 턴 종료 피해 EOD 대 K의 통제 독립 1,728경기는 12:47:27.146 KST에 모두 완료됐다. 전체 432묶음 +3.13%p(95% 근사 +1.78~+4.47%p), 같은 CPU +3.08%p로 사전 기준에 도달했다. 양쪽에 같은 시작 효과 카드를 지정했다. 개발 시드와는 겹치지 않는다. [통제 검증과 재생](https://github.com/Sonjuwan/card-duel/blob/05fc84f/docs/research/2026-12-11-d421-own-end-effects.md#독립-검증-완료)

상대 시작 패에 피해 원천을 둔 RS 대 K 대진은 13:42:10.037 KST에 누적 2,304경기를 완료했다. 이번 신규 2,304경기와 재사용 0경기를 검산했다. 전체 +0.35%p(95% 근사 −1.21%p~+1.91%p)로 사전 기준 미충족이다. [원장 검증과 재생](https://github.com/Sonjuwan/card-duel/blob/5d18ba2/docs/research/2026-12-11-d421-random-start-damage-holdout.md#독립-검증-완료)

시작 패를 고정하지 않은 EOD 대 K 대진은 13:49:27.378 KST에 누적 3,456경기를 완료했다. 이번 신규 2,946경기와 재사용 510경기를 검산했다. 전체 +0.93%p(95% 근사 +0.19%p~+1.67%p)로 사전 기준 미충족이다. [원장 검증과 재생](https://github.com/Sonjuwan/card-duel/blob/ba7e71f/docs/research/2026-12-11-d421-own-end-damage-unforced.md#독립-검증-완료)

시작 패를 선별하지 않은 TD 대 K 대진은 13:55:34.501 KST에 누적 2,304경기를 완료했다. 이번 신규 2,304경기와 재사용 0경기를 검산했다. 전체 +2.47%p(95% 근사 +0.61%p~+4.34%p)로 사전 기준 충족이다. [원장 검증과 재생](https://github.com/Sonjuwan/card-duel/blob/2a81115/docs/research/2026-12-11-d421-own-timed-removal-holdout.md#독립-검증-완료)

시작 패를 선별하지 않은 TR 대 K 대진은 14:28:11.120 KST에 누적 2,304경기를 완료했다. 이번 신규 1,638경기와 재사용 666경기를 검산했다. 전체 +3.17%p(95% 근사 +1.68%p~+4.65%p)로 사전 기준 충족이다. [원장 검증과 재생](https://github.com/Sonjuwan/card-duel/blob/1b91787/docs/research/2026-12-11-d421-temporary-control-return-holdout.md#독립-검증-완료)

고정 C 상대의 TD 대 K 대진은 14:35:42.342 KST에 누적 2,304경기를 완료했다. 이번 신규 2,304경기와 재사용 0경기를 검산했다. 전체 +1.35%p(95% 근사 −0.50%p~+3.19%p)로 사전 기준 미충족이다. [원장 검증과 재생](https://github.com/Sonjuwan/card-duel/blob/83a620e/docs/research/2026-12-11-d421-own-timed-removal-opponent-c.md#독립-검증-완료)

공개 전장 정리·자기 예정 제거 교차의 TD 대 P 대진은 15:16:03.953 KST에 누적 3,456경기를 완료했다. 이번 신규 581경기와 재사용 2,875경기를 검산했다. 전체 +3.70%p(95% 근사 +1.39%p~+6.02%p)로 사전 기준 충족이다. [원장 검증과 재생](https://github.com/Sonjuwan/card-duel/blob/f00cbcc/docs/research/2026-12-11-d421-own-timed-removal-cross.md#독립-검증-완료)

턴 종료 보충 판단 TF 대 TD 대진은 15:18:26.007 KST에 누적 2,304경기를 완료했다. 이번 신규 696경기와 재사용 1,608경기를 검산했다. 전체 +4.12%p(95% 근사 +2.57%p~+5.68%p)로 사전 기준 충족이다. [원장 검증과 재생](https://github.com/Sonjuwan/card-duel/blob/87c2ffe/docs/research/2026-12-11-d421-timed-removal-fallback-holdout.md#독립-검증-완료)

고정 C 상대의 TF 대 TD 대진은 15:21:33.487 KST에 누적 2,304경기를 완료했다. 이번 신규 974경기와 재사용 1,330경기를 검산했다. 전체 +3.56%p(95% 근사 +1.94%p~+5.18%p)로 사전 기준 미충족이다. [원장 검증과 재생](https://github.com/Sonjuwan/card-duel/blob/81a1540/docs/research/2026-12-11-d421-timed-removal-fallback-opponent-c.md#독립-검증-완료)

고정 C 상대의 TR 대 K 대진은 15:21:50.437 KST에 누적 2,304경기를 완료했다. 이번 신규 828경기와 재사용 1,476경기를 검산했다. 전체 +2.21%p(95% 근사 +0.85%p~+3.58%p)로 사전 기준 충족이다. [원장 검증과 재생](https://github.com/Sonjuwan/card-duel/blob/a82f5fc/docs/research/2026-12-11-d421-temporary-control-return-opponent-c.md#독립-검증-완료)

고정 C 시작 패 저점의 TF 대 TD 대진은 16:03:44.234 KST에 누적 2,304경기를 완료했다. 이번 신규 11경기와 재사용 2,293경기를 검산했다. 주 판정 +6.60%p(95% 근사 +4.27%p~+8.92%p)로 사전 기준 충족이다. [원장 검증과 재생](https://github.com/Sonjuwan/card-duel/blob/0b386e1/docs/research/2026-12-11-d421-timed-removal-fallback-low-opening.md#독립-검증-완료)

예정 제거 탐색·보충 판단 교차 TF 대 K 대진은 16:18:38.835 KST에 누적 3,456경기를 완료했다. 이번 신규 807경기와 재사용 2,649경기를 검산했다. 주 판정 +7.06%p(95% 근사 +4.76%p~+9.36%p)로 사전 기준 충족이다. [원장 검증과 재생](https://github.com/Sonjuwan/card-duel/blob/9e9f3c1/docs/research/2026-12-11-d421-timed-removal-fallback-cross.md#독립-검증-완료)

## 12-11 Windows 무인 인계

연구 브랜치 codex/ai-autonomous-handoff@7941d63의 사용자용 패키지 1.1.0을 검증했다. 승인 v0.38.0의 403종과 정식 v0.407.0에서 확인한 D421을 공통으로 사용한다. [연구기와 다운로드](https://github.com/Sonjuwan/card-duel/blob/codex/ai-autonomous-handoff/docs/research/2026-12-11-autonomous-handoff.md)

호스팅 Windows Server 2025에서 CMD를 열고 [연구 시작]을 한 번 눌렀다. A/B/C/D 136경기 후 상성별 효과가 달랐다는 결과로 새 덱 전이 64경기를 자동 시작해 완주했다. 두 연구의 신규 합계는 200경기, 재사용은 0경기다. 별도 시험에서 3경기를 안전 저장했고, 패키징만 바꾼 시험 업데이트 후 3경기 재사용과 신규 133경기를 확인했다. 손상된 업데이트는 거부됐고 롤백 후 경기 키와 원장은 동일했다. 이전 v0.36.0 원장도 보존했다. [Windows 실행](https://github.com/Sonjuwan/card-duel/actions/runs/48742272721) · [실험 원장과 화면](https://github.com/Sonjuwan/card-duel/actions/runs/48742272721/artifacts/16499771437)

이번 인계 시험은 독립 승격을 판정할 표본으로 사용하지 않는다. 연구 기준 A와 정식판 챔피언을 유지한다. 실물 Windows 노트북의 설치·장시간 지연과 사용자 저장본은 미확인이다.

1.1.0의 반복 시험에서 Windows가 상태 파일 교체를 일시 거부했다. 1.1.1에 원자적 교체 재시도를 넣고 호스팅 Windows Server 2025, Node v24.22.3에서 새 ZIP을 검증했다. 첫 A/B/C/D 대진 136경기 뒤 B의 예선 하락이 관측돼 A를 고정한 덱 단독 대진 128경기를 자동으로 골라 완료했다. 두 실험은 신규 264경기, 재사용 0경기였고 A 유지로 끝났다. 별도 저장·업데이트 시험은 3경기 재사용·신규 133경기와 중복 키 0을 확인했다. Linux의 실제 1.1.0 → 1.1.1 업데이트는 저장한 4경기를 유지하며 신규 132경기를 완료했다. [패키지와 집계 기록](https://github.com/Sonjuwan/card-duel/blob/cd85ab0/docs/research/2026-12-11-autonomous-handoff.md) · [Windows 실행](https://github.com/Sonjuwan/card-duel/actions/runs/48743246214) · [실험 원장과 화면](https://github.com/Sonjuwan/card-duel/actions/runs/48743246214/artifacts/16500496509)


## 12-11 Windows 1.2.0

기획 `7952c703df824f3991d712af2db803f38e146543`, 배포 소스 `0b6c0e0814e99888a2535a6914da59c0502ed67f`, 연구 기록 `98c95e6f10f2e074ee29671c9c6d3aac325b6534`, 연구기 브랜치 `codex/ai-combo-runtime`다. 승인 v0.38.0 403종·D421을 사용했다. T178의 경과 시간 선택과 T179의 표준 4×4 교정, T181의 도적 미라클·사제 생명력 연계의 공개 정보 역할 판단과 저점 집계, T182의 공식 채널 자동 업데이트를 연결했다. 연구판의 체계가 바뀐 구 원장은 해당 실행본을 보존하고 새 표준 집계에서 분리했다.

호스팅 Windows에서 1.1.1의 저장 경기 4건을 보존하며 최초 전환했다. 1.2.0에서 [업데이트] 한 번으로 시험판 1.2.1의 UI·작업 프로세스를 열어 신규 255경기와 재사용 9경기로 첫 실험을 끝냈다. 자동 선택한 덱 대진 128경기도 끝냈으며 키 중복은 없었다. 네트워크, ZIP 검증, 재실행 실패 복구를 확인했다. 사용자 Windows 실물과 디스크 부족 상황의 직접 시험은 남았다. [Windows 실행](https://github.com/Sonjuwan/card-duel/actions/runs/48753738353) · [검증 산출물](https://github.com/Sonjuwan/card-duel/actions/runs/48753738353/artifacts/16504632407)

독립 신규 832경기는 표준 384, 콤보 자연 192, 별도 저점 선별 256으로 구성했다. 후보 개선은 미판정이고 연구 기준 A를 유지한다. 정식 게임 AI 승격은 별도다. [항목별 상세 검증](https://github.com/Sonjuwan/card-duel/blob/98c95e6f10f2e074ee29671c9c6d3aac325b6534/docs/research/2026-12-11-combo-runtime.md)

Windows 연구기 배포본의 SHA-256은 `1217ddb6e7f4da5f03bbb2e843f9247bb8ec309489a7aae3a979a5699bbdcce9`다. [공식 채널](https://github.com/Sonjuwan/card-duel/blob/codex/ai-combo-runtime/research-channel/latest.json) · [1.2.0 ZIP](https://raw.githubusercontent.com/Sonjuwan/card-duel/codex/ai-combo-runtime/research-channel/Wayrune-AI-Research-1.2.0.zip) · [1.1.1 최초 전환 CMD](https://raw.githubusercontent.com/Sonjuwan/card-duel/codex/ai-combo-runtime/research-channel/WAYRUNE-RESEARCH-TRANSITION.cmd)


## 12-11 Windows 1.3.0

연구 구현 `85fa7bc27fab85fa588686ffedbba9ce27646f99`, 배포 `0c3b4f873061d4b4890399185197932060db3364`. Windows 1.2.0 완료 결과를 보존하고 v0.39.0 승인 403종의 새 환경에서 판단을 바꾼 두 세대 384경기를 실행했다. 연구 기준 A를 유지한다. [연구 및 사용 기록](https://github.com/Sonjuwan/card-duel/blob/8cb927aecc798126cc28ae257f4599f5667281f6/docs/research/2026-12-11-private-github-sync.md)

호스팅 Windows에서 DPAPI, 1.2.0 소급 저장, 1.3.1 시험 업데이트, 재연결·권한 거절·응답 유실·동시 쓰기를 검증했다. 격리 API의 결과 3건을 되읽어 일치했고 중복 커밋은 0건이었다. 실제 비공개 GitHub 저장소에 대한 쓰기·권한 회수 및 사용자 기기에서의 확인은 남아 있다. [Windows 실행](https://github.com/Sonjuwan/card-duel/actions/runs/48804355175) · [시험 증거](https://github.com/Sonjuwan/card-duel/actions/runs/48804355175/artifacts/16534291424)

ZIP SHA-256 `f7dfd9ec41251e97fa20909aacb7ceddc04fb2941417ed7017e30b4520426dcc`. [공식 업데이트 채널](https://github.com/Sonjuwan/card-duel/blob/codex/ai-combo-runtime/research-channel/latest.json)


## 12-12 최신 정식 카드풀 동기화

D462/T198. 소스 `0b762be76f57e8bc92d8f40f2a20816df10d7f58`, 배포 `e7b4ae11dccbd4288572ed5fdb175e856d07eb5b`. 연구기 1.4.1로 정식 v0.411.0 카드 v0.40.0 403종을 동기화했다. 실제 공개 채널에서 v0.39.0을 보존한 채 v0.40.0으로 적용했다. [구현 및 검증](https://github.com/Sonjuwan/card-duel/blob/bbfe8d1f674df56c8e0ea0a938bd6077d0d79fcb/docs/research/2026-12-12-official-card-pool-sync.md)

호스팅 Windows는 구 대진 5경기를 보존하고 새 16상성 기준선 264경기·재사용 0건을 검증했다. 게시 대기와 손상 파일은 전환 없이 처리했고 같은 카드풀 확인은 연구 중단 없이 완료했다. [Windows 실행](https://github.com/Sonjuwan/card-duel/actions/runs/48815607796) · [검증 산출물](https://github.com/Sonjuwan/card-duel/actions/runs/48815607796/artifacts/16539052690)

ZIP SHA-256 `2cc301ba96eb3dd46e254b8dd0c10f2dc5bc93d582441d43dc054e1f6314922f`. 사용자 Windows 실기는 미확인이다. [공식 업데이트 채널](https://github.com/Sonjuwan/card-duel/blob/codex/ai-combo-runtime/research-channel/latest.json)

## 12-12 연구기 중간 종료 보완

Windows 호스팅에서 1.4.1 업데이트 후 저장 경기부터 이어 썼다. 불리한 시작 패 진단 두 대진에서 신규 324경기와 재사용 6경기를 검산했다. 기존 1.4.1 패키지의 원래 계획 해시와 경기 파일의 해시를 보존했다. 제한된 시드 탐색으로 찾은 불리한 시작 패를 실제로 대전하고 중지·재개와 후속 대진 자동 시작을 확인했다. 기존 설치에서 [업데이트]로 받을 수 있다. [호스팅 Windows](https://github.com/Sonjuwan/card-duel/actions/runs/48830462091) · [검증 기록](https://github.com/Sonjuwan/card-duel/blob/14adcba2ab870c06ede5daa452b1c36ef3d70acc/docs/research/2026-12-12-research-continuation.md) · [공식 다운로드](https://raw.githubusercontent.com/Sonjuwan/card-duel/codex/ai-combo-runtime/research-channel/Wayrune-AI-Research-1.4.2.zip)
