# 웨이룬 v0.393.0 · 돌아온 마차

D325–D331이 반영된 정식 v0.390.0을 기준으로 전투 대사·카드 효과음과 챕터 1을 통합했다. v0.391.0 통합 이후 지역 풍경의 잘림을 재검사해 구도를 조정했고, 작은 가로 화면의 초소 단서와 보상 삽화까지 v0.393.0에서 확인했다. 카드 버전은 v0.33.0이다. [정식 플레이](https://sonjuwan.github.io/card-duel/ui-preview/)

- 소스 [3775a7c](https://github.com/Sonjuwan/card-duel/commit/3775a7cd421eeb8ac2abf17f2dd22384e10b58de) · 배포 [1e34831](https://github.com/Sonjuwan/card-duel/commit/1e34831aee52c11425d83b79388f2e4c1a2f08a5) · [GitHub Pages](https://github.com/Sonjuwan/card-duel/actions/runs/47345630577). 릴리스 `bded5b31592a49a4df21f7cd758382494a8a5a08536bfdea0f7043c4569f033c`. 공개 버전과 배포 파일 9개의 해시를 최종 빌드와 대조했다. [SHA-256](public-hashes.json)
- D335 · T088. 대사 설정을 켜 둔 상태에서 PC·가로 Chromium으로 실제 카드 사용을 재현했다. 카드 사용 샘플은 115ms이며 플레이어와 상대의 수락된 카드에 1회씩 발생한다. 640×300 무음에서는 0회였다. 기기 음성 합성과 미리듣기를 중지했고 기존 설정값을 보존했다. [PC 전투 녹음](battle-mix-1280.webm) · [가로 전투 녹음](battle-mix-768.webm)
- D335 · D308. 상대 135명의 540줄을 각 상대의 1·4·7·10번째 턴에 연결했고, 현재 540개 덱 변형의 대응을 검사했다. 상대 선공과 후공, 기존 턴 복원, 말풍선 소멸 뒤의 다음 카드 사용을 확인했다. 보통 속도에서 15자 대사는 약 1.8초, 33자·38자는 약 3.0초·3.4초 동안 표시됐다. 시간식은 `850 + 65 × 글자 수`ms이며 1,500–4,200ms로 제한한다. [PC](opponent-bubble-1280.jpg) · [가로 640](opponent-bubble-640.jpg) · [가로 768](opponent-bubble-768.jpg) · [가로 844](opponent-bubble-844.jpg)
- D312 · D320. 검문소, 빈 마부석, 숟갈과 바퀴살을 슬롯별 최초 진입에 재생한다. 전투 입력으로 소보스전을 끝내 15개 첫 승리 원고와 보상 지급을 확인했다. 8번에서 장면을 닫기 전 재접속했을 때 보상을 한 번만 지급했다. [오프닝 1](opening-1.jpg) · [2](opening-2.jpg) · [3](opening-3.jpg) · [오프닝 녹음](opening-mix.webm) · [3번](first-victory-3.jpg) · [8번](first-victory-8.jpg) · [10번](first-victory-10.jpg) · [12번](first-victory-12.jpg) · [15번](first-victory-15.jpg)
- D302 · T065. 5번 안내판의 못 자국, 6번 비룡 허물, 13번 가로보의 발톱 자국이 지역 선택 창의 잘림 영역 안에 들어오는지 PC와 가로 세 크기에서 검사했다. 원화와 독립된 전투판의 기존 터치 영역을 보존했다. [5번 이전](before-05.webp) · [현재](landscape-5.jpg) · [6번 이전](before-06.webp) · [현재](landscape-6.jpg) · [13번 이전](before-13.webp) · [현재](landscape-13.jpg) · [13번 가로 640](landscape-13-640.jpg) · [13번 전투판](approved-battle-landscape-13.jpg)
- D136. 교역로 수호병, 길목 치유사, 허수아비골렘, 정의의 칼날, 맹세의 기사, 성급한 호위병, 검은 용 어미의 이름과 그림을 기존 카드 ID에 연결했다. 일곱 장의 도감·덱 편집·손패, 전장 하수인 여섯 장, 두 지역 보상 카드와 다섯 일반 상대 초상을 대조했다. [이전·현재 삽화 비교](card-art-before-after.jpg) · [실제 손패](approved-cards-in-hand.jpg) · [지역 보상](approved-reward-cards.jpg) · [도감](approved-art-book.jpg) · [덱 편집](approved-art-editor.jpg) · [ID 대조](public-card-book-and-editor.txt) · [전장](approved-art-board.jpg) · [상대 초상](approved-portrait-crystal_sentinel.jpg)
- 웹·정식 PWA 빌드, 타입 검사, 회귀 1,169건, PWA 20건, 패키지 2건, 카드 607개·AI 챔피언 2개·체크섬 6개 검사, 기존 튜토리얼 브라우저 회귀 7건을 통과했다. [공개 장면 검사](public-scenes.txt) · [공개 전투 음향·타이밍](public-audio.txt) · [공개 15개 첫 승리](public-victories.txt)
- 공개 주소에서 서비스워커와 경기 저장을 유지한 세션으로 v0.390.0 → v0.391.0 → v0.392.0 → v0.393.0 각 갱신을 확인했다. 각 업데이트에서 튜토리얼과 초원길 샘플을 재개하고 오프라인에서 다시 열었다. [튜토리얼 갱신](update-tutorial.txt) · [초원길 갱신](update-prairie.txt)
- PC 1280×800, 가로 640×300·768×355·844×390에서 Chromium으로 검증했다. 소리는 브라우저 믹서 출력으로 녹음했다. 실제 Android Chrome·iPhone Safari의 출력과 온라인 대전 상대의 행동 지연은 미검증이다.

## 오프닝과 장면의 현장음

말발굽·종, 숟갈·난간은 CC0 공개 녹음의 일부를 잘라 음량·간격을 조정했다. 목재 충격음은 게임 안에서 세 박자로 편집했다. [말발굽·bruno.auzet](https://freesound.org/people/bruno.auzet/sounds/670854/) · [작은 종·Sadiquecat](https://freesound.org/people/Sadiquecat/sounds/791487/) · [나무 숟갈·sethlind](https://freesound.org/people/sethlind/sounds/265004/)
