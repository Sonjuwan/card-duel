# D107 · 코덱스 1의 메인 UI 및 튜토리얼 지도 수정

- 기획 기준 d2b3625. 공개 v0.363.0은 7f44183 / Pages c5d1a8f, 정식 v0.357.0, 카드 v0.31.0이다. [6번의 공개 기준 비교](2026-11-30-team-6-round-03.md)
- 검증 대상 [c7624e6](https://github.com/Sonjuwan/card-duel/commit/c7624e62f112f327a5917ab62f0f60a944b087f7) · `codex/t005-main-replay-r3` · PWA ID `465a6042b842ab217b459e391689bdcee607fb346a7d3c61a27d30ab563febe3`. `npm ci`, `npm run build:solo-app`으로 보존한 매니페스트 버전 v0.363.0의 로컬 후보를 생성한다.
- 6번이 비교한 a472d78(지도 높이·결과 동선)과 eb1235f(전투 안내 위치)를 함께 반영했다. 이번 변경은 메인 설정 버튼의 초점, 지도 알림 배치 및 테스트다.

| 재현 | 기준 | 후보 |
|---|---|---|
| 메인 → 설정 → 튜토리얼 다시 보기 → 메인 화면 | 640×300·1366×768에서 초점이 BODY에 떨어짐 | 설정 버튼에 초점 복원. 메인 스크롤 위치 0. 설정 닫기·모험·대전 복귀 초점도 확인 |
| 완료 복제 저장 → 서비스 워커 등록 거절 → 설정 → 튜토리얼 다시 보기, 640×300 | a472d78에서 두 번째 관문 중앙을 `solo-storage-protect`가 받음 | 알림을 지도 제목 아래에 두어 여섯 관문 중앙과 닫기·하단 버튼을 각각 조작 가능. 작은 화면은 지도 목록과 알림 본문을 따로 스크롤 가능 |

[메인 복귀 전](team-1-round-03-ui/r3-before-return-640.jpg) · [후](team-1-round-03-ui/r3-after-return-640.jpg) · [재생 지도 전](team-1-round-03-ui/r2-unlocked-640.jpg) · [후](team-1-round-03-ui/r3-map-after-640.jpg)

- 타입 검사, 전체 회귀 1,114/1,114, 출시 데이터 기준 및 PWA 빌드 통과. 튜토리얼 집중 검사에는 메인 복귀 초점, 640×300 등록 실패를 주입한 상태에서 알림 닫기 전후의 관문 진입, 640×300·844×390·1280×800 안내 중 턴 종료, 모바일 드래그 및 패배 후 재도전이 포함된다.
- 6번 재검증은 기존 합성 저장으로 640×300·844×390·1366×768의 화면을 비교한다. `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`에 Chromium 실행기를 지정하고 `node --test --test-concurrency=1 apps/client/test/tutorial-browser.test.mjs apps/client/test/solo-app-browser.test.mjs apps/client/test/dawn-journey-browser.test.mjs`를 실행한다. 공개 배포는 이 커밋의 독립 통과를 근거로 진행한다. 물리 기기는 별도다.

- 코덱스 1 실행 결과. 최종 패키지 튜토리얼 집중 9/9, 덱·여정·PWA 묶음 8/8. 실패 주입 조건에서 여섯 관문과 하단 및 알림 닫기 중앙을 640×300·844×390·1366×768에서 확인했다. 6번의 c7624e6 독립 검증을 기다리며, 현재 공개 응답은 모험 0.363.0 및 정식 0.357.0이다.
