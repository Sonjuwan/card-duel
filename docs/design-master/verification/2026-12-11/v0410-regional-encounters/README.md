# I270 · 정식 v0.410.0 지역 조우와 전장

[정식 플레이](https://sonjuwan.github.io/card-duel/ui-preview/) · [Pages 배포 실행](https://github.com/Sonjuwan/card-duel/actions/runs/48763369716) · [측정 결과](results.json) · [공개 파일 27개 해시](public-file-sha256.txt)

정식 v0.409.0을 기준으로 T180·T183–T188을 통합했다. 현행 카드 v0.39.0의 네 장은 승인된 수치만 변경했다. 지역 전투는 저장된 판본·난이도로 이어가며, 실제 v0.409.0 설치본을 공개 경로에서 업데이트한 뒤 오프라인으로 구 초원길 경기·새 지역 경기·저장 덱을 복원했다.

공개판 640×300·844×390·1280×800에서 실제 메뉴로 진입했다. 조우 카드와 같은 ID를 소개·멀리건·전투 초상·재접속·승리 보상에서 확인했다. 전장 밀도와 능력치 확인에는 실제 경기의 저장에 정해진 하수인·손패·마나와 마무리 상황을 준비했다.

| 작업 | 검증 |
| --- | --- |
| T180 · D435 | 일반 10·희귀 15·영웅 20·전설 25로 새 전투를 시작했다. 실제 AI 행동과 생성·저장·복원 레벨을 확인했다. 기존 레벨 15 저장을 그대로 재개했다. |
| T183 · D438 | 풍경과 독립 정보 패널, 공통 축의 네 확률 막대, 단일 뒤로가기, 실제 덱 선택을 공개 세 해상도에서 확인했다. 소개·전투·재접속의 조우 초상과 승리 보상의 ID를 대조했다. |
| T184 · D439 | 망령 기사의 4마나 2/5·돌진·언데드를 도감·덱 편집·실제 소환에서 확인했다. 이전 판본의 지역 저장에서 3/4로 소환했다. |
| T185 · D440 | 스톰윈드 용사의 7마나 5/6을 확인했다. 실제 소환 뒤 다른 아군 하수인은 3/2에서 4/3으로 바뀌었다. |
| T186 · D442 | 항구의 방패 선원의 5마나 4/5·도발을 확인하고 실제 엔진에서 피해 5로 제거했다. |
| T187 · D441 | 갈대밧줄지기 1마나 0/4와 공허방랑자 1마나 1/3을 도감·덱 편집·실제 소환에서 확인했다. 두 하수인 모두 도발을 유지한다. |
| T188 · D443 | 옛 초원길 전장 구성으로 9지역 전용 원화를 적용했다. 844×390에서 9지역, 640×300·1280×800에서 초원길·해안·잊힌 교역로·폐허의 적은 하수인과 7대7 화면을 대조했다. |

## 실제 게임 캡처

- 지역 탐색 [이전 640×300](640-before-grassroad-explore.jpg) → [현재 640×300](640-04-odds.jpg) · [844×390](844-04-odds.jpg) · [1280×800](1280-04-odds.jpg)
- [덱 직업 선택](844-04-deck-class.jpg) → [조우 카드](640-05-opponent.jpg) → [상대 초상과 영웅 능력](640-06-battle.jpg) → [동일 카드 보상](640-07-reward.jpg)
- 해안 [이전](640-before-coast-full.jpg) → [현재](640-board-coast-full.jpg) · 잊힌 교역로 [이전](640-before-lost_trade-full.jpg) → [현재](640-board-lost_trade-full.jpg) · 금단의 폐허 [이전](640-before-forbidden-full.jpg) → [현재](640-board-forbidden-full.jpg)
- 카드 [도감](1280-catalog-citadel_knight.jpg) · [덱 편집](1280-editor-citadel_champion.jpg) · [전투의 갈대밧줄지기](1280-battle-wr1_reed_rope.jpg) · [구판의 망령 기사](1280-legacy-citadel_knight.jpg)

844×390 실제 전장 9지역에서 양측 하수인 7기와 네 모서리 원화를 비교했다.

[초원길](844-board-grassroad-full.jpg) · [숲속 오솔길](844-board-woodpath-full.jpg) · [산악 교역로](844-board-mountain_trade-full.jpg) · [해안 마을](844-board-coast-full.jpg) · [버려진 마을](844-board-abandoned-full.jpg) · [용의 발자취](844-board-dragon_trail-full.jpg) · [북부 변경](844-board-north-full.jpg) · [잊힌 교역로](844-board-lost_trade-full.jpg) · [금단의 폐허](844-board-forbidden-full.jpg)

Chromium에서 9지역의 메뉴→전투 BGM 전환과 전투 효과음 발생을 측정했다.

## 남은 확인

- 실제 Android Chrome·iPhone Safari의 터치·설치 후 재실행
- T162·T163 기기 스피커와 이어폰으로 BGM 청감 평가
