# 코덱스 1 → 코덱스 6 · 모험 전투 복귀

[6팀 명령](../orders/2026-11-29-six-teams.md) · [6번 저장·보상 검증 기준](2026-11-29-team-6-save-regression.md) · [UI 기준](../UI_DESIGN.md) · [모험 기준](../ADVENTURE_DESIGN.md)

- 대상은 T005 UI 동선, D049 여정, D063·D064 기존 UI와 D072 도감·덱메이커 회귀다. 명령 기준 `design/master@0fcf65b`.
- 재현 기준판은 공개 여명의 길목 v0.361.0, 소스 [dfacd0a](https://github.com/Sonjuwan/card-duel/commit/dfacd0a69bae5c590c71045f43542e9043061e18), Pages [2fc4169](https://github.com/Sonjuwan/card-duel/commit/2fc4169e5ca8070bb8e860a754db371f9fd0e06f), 활성 카드 v0.31.0.
- 통합 후보는 `codex/t005-adventure-navigation` [fc367b5](https://github.com/Sonjuwan/card-duel/commit/fc367b5e494bd13784947787084a1d87513a0356), v0.361.1. 배포 이력은 [구현 상태](../IMPLEMENTATION_STATUS.md)에서 추적한다.

| 재현 경로 | v0.361.0 공개 기준판 | 후보 기대값 |
|---|---|---|
| 홈 → 모험 → 초원의 갈림길 → 모험 전투 시작 → 멀리건 확정 → 전투 설정 → 항복하기 → 대전 결과 → 복귀 | 버튼은 ‘대전 준비로 돌아가기’라고 표시하지만 실제로는 여명의 길목에 도착한다. | 버튼은 ‘여명의 길목으로 돌아가기’라고 표시한다. 현재 여정 지역에 도착하고 ‘메인으로’로 홈에 복귀한다. |
| 전투 설정 → 저장 후 나가기 또는 대전 결과 → 복귀 → 키보드 Tab | 복귀 직후 `document.activeElement`는 BODY다. | 지역 제목에 초점이 가고 다음 Tab은 플레이 모드의 모험 탭에 도착한다. 저장 중인 경기는 ‘모험 이어하기’에서 다시 연다. |
| 일반 모험 3승의 첫 보상이 생긴 승리 → 결과에서 복귀 → ‘모험 카드 획득’ → 확인 | 6번 표의 기존 보상 검증 경로. | 확인 버튼에 먼저 초점이 가고, 닫으면 지역 제목으로 복귀한다. ‘격돌’ 1장, 일반 모험 3/36승, 보유 134/382종이며 다시 열었을 때 보상창이 재표시되지 않는다. |
| 개발자 모드 → 여명의 길목 시험 → 시험 전투 → 대전 결과 → 복귀 | 공유 전투 결과에 보통 대전의 라벨을 사용한다. | ‘시험 설정으로 돌아가기’로 표시하며 시험 제목에 초점이 가고 기존 설정을 유지한다. |

공개 640×300·844×390 가로 및 1280×800 Chromium에서 결과 라벨과 BODY 초점을 재현했다. 후보에서는 같은 화면 크기 및 1024×768 터치 Chromium에서 모험·투기장 진입, 저장·재개 및 결과 복귀를 검사했다. 보상 알림은 복제 프로필에 기존 2승 상태와 승리 직전 전장을 준비하고 마지막 공격을 엔진에서 수행했다.

[모험 경로 브라우저 테스트](https://github.com/Sonjuwan/card-duel/blob/fc367b5e494bd13784947787084a1d87513a0356/apps/client/test/dawn-journey-browser.test.mjs) · [도감·덱메이커 회귀](https://github.com/Sonjuwan/card-duel/blob/fc367b5e494bd13784947787084a1d87513a0356/apps/client/test/collection-tap-browser.test.mjs)

6번은 기존 [저장·보상 통합 표](2026-11-29-team-6-save-regression.md)의 4단계에서 기준판과 후보의 버튼명을 각각 사용한다. 모험·저장·보상 및 기존 덱 대조는 해당 표의 기대값을 사용한다. 실기 검증은 별도다.
