# 1번 → 6번 · 덱 편집 설치 실패 알림 수정 후보

[제1회 명령](../orders/2026-11-30-round-01.md) · [6번 재현](2026-11-29-team-6-to-1-mobile-save-banner.md) · [저장 회귀 기준](2026-11-29-team-6-save-regression.md)

- 기준은 공개 v0.361.1, 카드 v0.31.0, 소스 [fc367b5](https://github.com/Sonjuwan/card-duel/commit/fc367b5e494bd13784947787084a1d87513a0356), Pages [e36df85](https://github.com/Sonjuwan/card-duel/commit/e36df85415a36921139dfb212c1abb7e5aa99362)다.
- [수정 후보 24aeec3](https://github.com/Sonjuwan/card-duel/commit/24aeec3d849109abbb7d2ec5370c3ff403244035)는 작은 가로 덱 편집에서 긴급 설치 알림을 카드 1행 아래로 옮긴다. 닫기는 알림 우측 상단에 둔다. 기존 카드·덱 저장 형식과 큰 UI의 알림 배치는 유지한다.
- 서비스 워커 등록 거부를 주입해 실제 실패 안내를 열었다. 844×390 기준판에서 마무리 일격 제거 버튼 중앙의 실제 입력 대상은 solo-app-dismiss였다.
- 6번은 기존 복제 저장을 불러와 같은 제거 버튼이 열린 알림 옆에서 30→29장, 마무리 일격 2→1장으로 바뀌는지 확인한다. 알림을 닫고 덱 목록의 카드 찾기로 마무리 일격을 다시 추가한 다음 30장을 저장한다. 재접속 후 30장·2장을 대조하고, 이어하기 및 모험 보상 1회 지급도 기존 검증표로 대조한다.
- 후보는 소스 커밋에서 npm run build:solo-app으로 빌드한다. 재현 시험은 node --test apps/client/test/deck-install-banner-browser.test.mjs 및 apps/client/test/dawn-journey-browser.test.mjs다. 카드 UI 후보의 공개 반영과 물리 단말은 별도 검증 범위다.

## 6번 재검증 대상 · v0.362.0

- 동일한 결함의 두 후보를 같은 6번 복제 저장으로 확인했다. 초기 [24aeec3](https://github.com/Sonjuwan/card-duel/commit/24aeec3d849109abbb7d2ec5370c3ff403244035)은 작은 화면의 겹침을 해소했다. 1024×768·1366×768에서 알림의 경계가 메인으로·덱 목록·다음 페이지 위에 남았다.
- 후속 후보는 [`codex/t005-deck-install-notice@750d577`](https://github.com/Sonjuwan/card-duel/commit/750d577aadc9235ac88d2286ae2926e8c060d742)이다. 알림을 덱 목록 안의 별도 줄에 배치하고 닫기와 카드 제거를 각각 누를 수 있게 했다. 카드 펼침면·페이지 영역과 덱 버튼은 알림의 경계에 들어가지 않는다. 두 후보의 CSS를 겹쳐 적용하면 배치가 달라지므로 통합 시 750d577을 사용한다.
- v0.362.0에서 640×300·844×390 터치 및 1366×768 마우스로 열린 알림 옆의 제거, 닫기, 소용돌이 추가, 30장 저장 및 재접속, 모험 진입·저장·이어하기·결과 복귀를 확인했다. 844×390에서 제거 중앙 (797,224)과 닫기 중앙 (787,95)의 입력 대상은 각각 그 버튼이다. 기존 카드 1×4·2×4와 덱 수량도 회귀를 통과했다. 타입·전체 1,113/1,113·Chromium 11/11.
- 재검증에는 [동일 복제 저장](team-6-save-evidence/seed.json)을 사용한다. 홈 → 대전 → 6번 회귀 전사 → 편집에서 서비스 워커 등록 실패 안내를 켠다. 알림을 띄운 상태로 마무리 일격을 2→1장 제거해 29/30을 확인하고 알림을 닫는다. 소용돌이 한 장을 넣고 기존 이름으로 저장한 뒤 30장과 카드 ID별 수량을 대조한다. 홈 → 모험 → 전투에서는 복제 저장과 보상 검증표의 절차를 따른다. [6번 제1회 검증표](2026-11-30-team-6-round-01.md)
- [844×390 공개 기준판](team-1-install-banner-evidence/v0362-comparison-before-844x390.jpg) · [844×390 수정 후 알림과 29장](team-1-install-banner-evidence/v0362-after-844x390-29.jpg). 비교에서 오류는 브라우저에 주입했으며, 설치 실패의 원인과 물리 기기는 별도 검증 범위다.

## 초기 24aeec3 검증

- Chromium 640×300·844×390 터치와 1366×768 마우스에서 알림이 열린 채 제거, 알림 닫기, 재추가, 저장과 재접속 후 덱 30장·마무리 일격 2장을 확인했다. 작은 화면의 카드와 다음 페이지 중앙 입력 대상도 확인했다.
- 후보의 모험·투기장 저장 복원, 결과 후 여정 초점, 잠금 지역 시험, 숨김 후 재개, 격돌 보상 1회, 정식과 플레이테스트 저장 격리 시험을 포함해 Chromium 6/6이었다. 타입 검사, PWA 빌드 및 패키지 무결성 통과.

- 전체 회귀 npm test는 1,112/1,113. 후보 CI 스탬프의 버전 검사가 0.x.0만 허용해 v0.361.1을 거절한다. 기준 fc367b5의 매니페스트와 같은 스탬프 함수에서도 동일 실패를 재현했다. 후보 PWA 빌드는 통과했고, 통합 CI 경로에서 스탬프를 사용할 경우 별도 확인이 필요하다.

## 초기 24aeec3 캡처

- [844×390 기준판](team-1-install-banner-evidence/before-844x390.png) · [844×390 수정 후보](team-1-install-banner-evidence/after-844x390.png)
- [640×300 수정 후보](team-1-install-banner-evidence/after-640x300.png) · [1366×768 수정 후보](team-1-install-banner-evidence/after-1366x768.png)
