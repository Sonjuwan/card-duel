# D380 · v0.399.0 지역 보상 창 공개 검증

- [정식 플레이](https://sonjuwan.github.io/card-duel/ui-preview/) · 게임 v0.399.0 · 카드 v0.34.0.
- [소스 f84f754](https://github.com/Sonjuwan/card-duel/commit/f84f75412af8644d2c4b0ebd5379712f4fc6e3ef) · [Pages eabf6d8](https://github.com/Sonjuwan/card-duel/commit/eabf6d8aafa9e1f956ba4c8add96ab6396a7e7b3) · [배포 실행](https://github.com/Sonjuwan/card-duel/actions/runs/47402167514).
- 공개 릴리스 `73a1b234c6e7cbd3b3c5c5d3c8a2df91f97cd4354ebe34fc94b76e21f333d211`. 모든 운영 패키지 파일의 바이트를 공개판과 대조했다. [SHA-256](sha256.txt)

v0.398.0에서 초원길 2번 바람의 목초지의 보상 창을 640×296 CSS 픽셀, DPR 2로 열었다. 창의 내용은 보이는 높이보다 82 CSS 픽셀 길었고 카드 하단과 페이지 번호가 잘렸다. [변경 전 화면](reward-gallery-before-640x296.jpg)

- 공개 v0.399.0의 작은 가로 화면에서는 첫 화면에 카드 네 장과 양옆 화살표, 하단 페이지 번호가 들어간다. 위아래 스와이프는 창·책·배경의 위치나 페이지를 바꾸지 않는다. 네 페이지를 차례대로 넘겨 원래 보상 카드 16장을 확인했고, 카드를 확대하고 닫은 뒤 같은 페이지에 머물렀다. [640×296](reward-gallery-640x296.jpg)
- 844×390 터치에서는 카드 확대·지도 복귀와 좌우 스와이프의 페이지 전환을 확인했다. PC 1280×800에서는 2행 8장의 클릭 지점과 확대·복귀를 확인했다. [가로 844×390](reward-gallery-mobile.jpg) · [PC](reward-gallery-desktop.jpg)
- 정식 경로에서 첫 소보스의 승리를 정산해 실제 해금 목록을 확인했다. 결말의 ‘카드 보기’에서 지급 목록을 확인하고 같은 결말로 돌아왔으며, 2번 오프닝을 거쳐 바람의 목초지 지도에 도착했다.
- 타입 검사, 회귀 1,184건, PWA·패키지 23건, 카드 데이터 무결성 검사와 웹·PWA 빌드를 통과했다. 공개 v0.398.0에서 시작해 저장한 초원길 경기를 같은 경로에서 업데이트 후 이어 갔고, 다음 턴을 진행한 뒤 오프라인에서도 다시 열었다.
- 모바일 조작은 Chromium 터치 에뮬레이션을 사용했다. 실물 Android와 iPhone은 미확인이다.
