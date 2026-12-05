# v0.403.0 · T134 사제 카드 해금 검증

- 게임 v0.403.0 · 카드 v0.35.0. [정식 플레이](https://sonjuwan.github.io/card-duel/ui-preview/)
- [소스 e0eb4d8](https://github.com/Sonjuwan/card-duel/commit/e0eb4d8ac4c8bbc75ac4c7eef632316fe9ca5454) · [배포 aed2f9a](https://github.com/Sonjuwan/card-duel/commit/aed2f9aed1736663ed240b9dd079357744a0e7b6) · [Pages 실행](https://github.com/Sonjuwan/card-duel/actions/runs/47507654680)
- 공개 `version.json`과 배포 패키지 27개 파일이 최종 운영 빌드와 일치했다. [SHA-256](sha256.txt)

## 신규 슬롯

- 정식 PC에서 침묵을 기본 세트·0마나로 확인하고 사제 덱에 추가했다. 영혼의 투영은 첫 격파 전 도감과 덱 편집기의 보유 목록에서 찾을 수 없었다. [기본 침묵](d390-starter-silence.jpg) · [해금 전 도감 검색](d390-locked-projection.jpg)
- 정식 가로 터치에서 바람의 목초지 보상 미리보기와 첫 격파 보상 16개 ID를 같은 순서로 확인했다. 영혼의 투영(일반·3마나)이 한 번 표시됐고, 침묵은 초기 해금에서 사용할 수 있었다. 실제 전투에서 상대가 다음 드로우에 탈진하도록 준비한 체크포인트를 이어 완료했다. 도감의 오리지널 세트에서 영혼의 투영 보유 2장을 확인하고 사제 덱에 추가했다. 재접속과 완료 지역을 다시 열었을 때 첫 격파 보상이 반복되지 않았다. [미리보기](d390-upcoming-projection.jpg) · [첫 격파](d390-earned-projection.jpg) · [공개 브라우저 로그](public-browser.txt)

## 기존 슬롯

- 정식 v0.402.0의 2스테이지를 이미 깬 슬롯을 v0.403.0으로 갱신했다. 저장 삭제·재클리어 없이 영혼의 투영을 사용할 수 있었고 기존 사제 덱의 30장과 3스테이지 진행 경기의 체크포인트를 그대로 복원했다. 브라우저가 오프라인인 상태에서도 같은 결과를 확인했다. [공개 업데이트 로그](update-public-final.txt)
- 기존 형식으로 2스테이지 전에 시작한 슬롯도 영혼의 투영 소유를 유지했다. 새 형식은 첫 접속에 한 번 기록됐고, 이후 다시 접속해도 진행과 소유가 반복 변경되지 않았다. [공개 브라우저 로그](public-browser.txt)

정식 v0.34.0과 비교해 카드 DB의 두 희귀도 필드만 달라졌다. 사제 25장의 구성은 기본 10·일반 6·희귀 5·영웅 3·전설 1이다. 타입, 회귀 1,193건, 데이터 무결성, 웹·PWA 빌드, PWA·패키지 23건 및 기획 검증을 통과했다. 가로 터치는 Chromium 844×390 에뮬레이션을 사용했다. Android·iPhone 실기와 OS 독립 설치 앱 실행은 미확인이다. [PWA 검사](pwa-final.txt) · [기존 XP·투기장 가로 회귀](side-browser.txt)
