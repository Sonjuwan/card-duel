# 웨이룬 v0.390.0 · D325–D331 정식 검증

게임 v0.390.0, 카드 v0.33.0. 직전 정식 v0.389.0. [정식 플레이](https://sonjuwan.github.io/card-duel/ui-preview/)

- 정식 소스 [b6c20c1](https://github.com/Sonjuwan/card-duel/commit/b6c20c16359546bdd868de9afa48979540c6c796), Pages 배포 [5694115](https://github.com/Sonjuwan/card-duel/commit/569411554a8d4ed7cf06d2a1a0b942579211827c), [Pages 성공 로그](https://github.com/Sonjuwan/card-duel/actions/runs/47337969775).
- PWA 릴리스 `e269287ab2df2f3d5b981bf77798420860357c421542fb0d42091dcbacfc67b0`. 정식 주소의 `version.json`과 패키지 9개 파일의 SHA-256을 최종 산출물과 대조했다. [공개 파일 해시](public-hashes.json)
- 착수 당시 미배포 v0.390.0 후보 [e0af348](https://github.com/Sonjuwan/card-duel/commit/e0af3489a78c1690c00de4cc4d1cda9a3d664a10)와 릴리스 기준 [db8c546](https://github.com/Sonjuwan/card-duel/commit/db8c546180c74797858764a6aa65f31e1b2ecdb0)의 이력을 확인하고 PR #18을 이어서 작업했다. [PR #18](https://github.com/Sonjuwan/card-duel/pull/18)

## 결정별 결과

| 결정 | 공개 Chromium 확인 | 화면 |
| --- | --- | --- |
| D325 · T078 | 1–6탄 모두 훈련 교관 이름·초상과 상대 영능 제거를 확인했다. 2탄 시작 체력 19, 검증 수순의 6턴 시작 체력 8 이상을 대조했다. 6/6 도발에 첫 화염구, 불기둥과 8/8 용암 거인 후 7턴에 두 번째 화염구로 승리했다. 체력 5가 담긴 이전 체크포인트에서 8로 복원하며 양쪽 손패·덱·전장·턴을 유지했다. | [예전 저장 복원](instructor-old-turn-six.jpg), [6턴 전장](lesson-two-turn-six.jpg), [두 번째 화염구 승리](lesson-two-fireball-win.jpg) |
| D326 · T079 | 640×300·768×355·844×390에서 접은 손패의 양쪽 현재 마나 1·2와 펼친 손패의 상세 마나 1/3·2/4, 재접기를 확인했다. | [가로 640](mana-folded-640.jpg), [가로 768](mana-folded-768.jpg), [가로 844](mana-folded-844.jpg) |
| D327 · T080 | PC에서 마우스로 안내를 넘겨 전장으로 포커스를 보낸 뒤에도 Space 한 번으로 한 단계만 진행했다. 키 반복과 떼기를 검사했고 새 소개, 다음 경기, 최종 초원길 이동 및 유지된 완료 기록을 대조했다. 안내가 닫힌 전장에서는 수동 조작을 유지했다. 텍스트 입력, 대화상자, 포커스한 재시작 버튼의 기본 Space 동작도 확인했다. | [읽기 안내](keyboard-guide.jpg) |
| D328 · T081 | 같은 사제 카드 손패·하수인에서 현재 할인 비용, 침묵, 변한 4/5 수치를 확인했다. PC 단일 카드와 모바일 현재 상태/원본 비교를 확인했다. | [손패 이전](before-pc-hand-priest.jpg), [손패 이후](after-pc-hand-priest.jpg), [전장 이전](before-pc-board-priest.jpg), [전장 이후](after-pc-board-priest.jpg), [모바일 비교](mobile-comparison-768.jpg) |
| D329 · T082 | 시린빛 점쟁이의 양쪽 효과 드로우와 양쪽 턴 시작 드로우를 재생했다. 손패 9장에서 둘째 카드만 소각됐고 상대 손패 10장에서는 두 장이 순서대로 드러났다. 정상 상대 드로우는 뒷면을 유지했다. 엔진·재생 검사는 양측 시점의 공개 범위, 덱·손패 장수, 빈 덱의 탈진을 확인했다. | [내 덱 옆](overdraw-own.jpg), [상대 덱 옆](overdraw-opponent-mobile.jpg) |
| D330 · T083 | 훈련장과 어두운 초원길 14 전장에서 양쪽 금빛 막과 도발·공격 가능 표시·수치를 비교했다. 첫 공격 직후 보호막만 사라져 생명력이 유지됐고 다음 타격은 7→5였다. 침묵은 피해 흡수 효과 없이 보호막을 제거했다. | [훈련장](shield-taunt-ready.jpg), [초원길 14](dark-folded-shield-frame.jpg) |
| D331 · T084 | 동일 크기의 사제·공용 카드를 손패와 확대에서 대조했다. 직선 결 시안과 원본 돌결을 살린 청회색 보조색을 비교해 후자를 적용했다. 조작 가능 녹색, 조건부 주황, 사제 희귀와 공용 기본 표식, 이름과 능력치를 확인했다. | [직선 결 시안](marble-study-straight-grain.jpg), [밝은 화면 사제](after-pc-board-priest.jpg), [밝은 화면 공용](after-pc-board-neutral.jpg), [어두운 가로 손패](dark-open-shield-frame.jpg), [사제 확대](dark-card-priest.jpg), [공용 확대](dark-card-neutral.jpg) |

## 측정 및 검사

- D328 실측 PC 1280×800. 카드 185×286.75 → 330×480 CSS px. 삽화 163×151.47 → 297.63×279.56 CSS px. 절대 면적과 삽화 면적이 모두 커졌고 카드 안 비율은 46.5% → 52.5%였다. [이전 손패](before-pc-hand-priest.jpg) · [현재 손패](after-pc-hand-priest.jpg) · [이전 전장](before-pc-board-priest.jpg) · [현재 전장](after-pc-board-priest.jpg) · [가로 터치 비교](mobile-comparison-768.jpg)
- D329 보통 속도의 소각 큐는 같은 효과 첫 세 장에 1,260ms, 네 번째부터 980ms다. 정지 공개 구간은 각각 약 820ms와 640ms다. 손패에 도착하는 정상 드로우에는 기존 540ms·280ms를 적용한다.
- D331 대리석 밝은색 `#fff9ec`, `#fff6e6`, 보조색 `#bac8d4`, `#afc0d3`. `frame-priest.webp`의 자연석 결을 hard-light로 혼합했다. 확대·전체 카드 질감 타일은 74–156px, 접힌 손패는 44px, 접힌 손패 테두리는 3px다.
- 타입 검사, 회귀 1,169건, 웹·PWA 빌드, 실제 이전 패키지를 쓴 서비스워커·PWA 20건과 패키지 검사 2건이 통과했다. 카드 정의 607개·AI 챔피언 2개·체크섬 6개를 대조했다. 중첩 실행에서 시간 초과·워커 타이밍 실패가 났고 동시 실행을 2개로 제한한 전체 재실행은 통과했다.
- 튜토리얼 기존 Chromium 검사 22건을 통과했다. 1–6탄, 손패·드래그, 선택, 이전 저장, 안내와 결과 진행을 검사했다. 공개 브라우저 검증은 메뉴로 진입했고 검사 전용 체크포인트로 희귀 전장 상태를 재현했다. 가로 세 크기의 수업 소개와 접힌 마나 경계는 겹침이 없었다. [키 동작 및 안내 검사](public-accessibility.txt) [재현 코드](https://github.com/Sonjuwan/card-duel/blob/b6c20c16359546bdd868de9afa48979540c6c796/apps/client/test/d325-d331-browser.test.mjs)
- 공개 대표 검사 11건은 최초 통과 10건과 보호막 재검사 1건이다. 보호막의 형성 애니메이션과 두 번째 명중 프레임을 기다리도록 브라우저 검사를 보완했다. 추가 마나 겹침·키 기본 동작 2건을 통과했다. [최초 공개 검사](public-browser.txt) · [보호막 재검사](public-shield-recheck.txt) · [검사 보완 커밋](https://github.com/Sonjuwan/card-duel/commit/1e1d70b)
- 정식 주소에 v0.389.0 서비스워커와 튜토리얼·초원길 저장을 먼저 만든 두 가로 Chromium 세션을 유지했다. 정식 배포 후 기타 → 게임 업데이트에서 0.390.0을 적용했다. 데이터 초기화 없이 이전 튜토리얼에서 카드 사용과 2,000ms 공개, 초원길에서 턴 종료가 진행됐다. 네트워크를 끈 뒤 양쪽 경기를 각각 다시 열었다. [튜토리얼 로그](update-tutorial.txt) · [초원길 로그](update-prairie.txt)
- PC 1280×800과 DPR 2 모바일 640×300·768×355·844×390은 Chromium 검증이다. 실제 Android Chrome 및 iPhone Safari는 기기 접근이 없어 미검증이다.
