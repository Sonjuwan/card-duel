# RUNEHALL T1100 통합 인계

## v0.340.0 통합 후보

`integration/v0.340-t1100`은 공개 릴리스 `0438269`를 기준으로 보상의 길과 현재까지 검증된 T1100 효과를 통합한다. v0.340의 화면 전체화면 제어를 유지한다. 새 활성 카탈로그 `data/cards/v0.24.0.json`은 기존 437종 중 기본 카드 10종과 비수집 토큰 1종의 동일 ID 정의를 교체한다. 나머지 426종과 이전 `v0.23.0.json`은 보존한다. 서버와 오프라인 빌드는 같은 활성 파일을 사용한다.

기존 오리지널 보상과 익스팬션 미리보기는 보상의 길에 연결됐다. 신규 수집 가능 확장팩 카드는 현재 활성 카탈로그에 포함되지 않으므로 제1확장팩은 잠금 상태로 표시되고 이월 XP는 보존된다. 신규 카탈로그 해시에 맞는 AI 챔피언이 없어 기본 가중치로 작동한다. 기존 AI 챔피언 파일은 보존했다. 이전 해시로 저장한 진행 중 경기는 해당 카탈로그의 빌드에서 이어서 진행해야 한다. 보유 카드, XP, 덱 및 퀘스트 데이터는 기존 마이그레이션을 적용한다.

v0.340.0 검증은 타입 검사, 웹·오프라인 PWA 빌드, 회귀 1,008개, 별도 설계·퀘스트 10개, Chromium 보상 화면·마이그레이션 4개 및 로컬 배포 사전 점검을 통과했다.

아래 기록은 앞선 v0.338.0 개발 단계 이력이다.

## 기준과 작업 분리

작업 브랜치는 `feature/runehall-sequential-rewards`이고 기준은 공개 릴리스 v0.338.0 `549925d`다. 보상의 길 `e8c4c31`, 지급 XP와 저장 마이그레이션 `bcce594`, 공식 설계 및 첫 전투 카드 `2ba06ad`를 순서대로 쌓았다. 정령의 공명과 토큰은 그 다음 커밋에서 추가했다. 보상의 길 부문을 먼저 합칠 때 앞선 두 커밋만 선택할 수 있다.

`data/designs/t1100/runehall-t1100-design.json`은 사용자 제공 원본이다. SHA-256은 `0eca2ccab431b2ab930243ea02fee79c30b1acf9bbda12942818760f116c5029`이다. 정적 검산에서 수집 535종, 비수집 72종, 총 607종과 기존 437개 ID 보존을 확인했다. 535종을 규칙상의 복제 한도로 환산하면 1,008장이다.

## 실행 가능한 카드와 실제 적용 상태

- `data/designs/t1100/compiled-basic.json`에 실행 가능한 기본 카드 10종을 변환했다. ID는 `moon_spark`, `ancestral_renewal`, `crown_sentinel`, `star_fall`, `winter_field`, `recruit`, `ironwood_guardian`, `herb_doctor`, `lava_rager`, `earth_mage`다.
- `data/designs/t1100/compiled-tokens.json`에 비수집 정령 토큰 `tree_spirit`을 변환했다. 실행 가능한 11종은 검증 단계에 있으며 현재 릴리스의 활성 전투 카탈로그는 437종이다.
- 엔진·카드 검색·관리 화면에 기계, 언데드, 정령을 추가했다. 덱 탐색은 실제 덱 개체를 기준으로 시드 무작위 추출을 하고, 지정된 비용·종족·유형·서로 다른 종류 조건을 지원한다. 후보가 없을 때 탐색은 종료되며 탈진을 추가하지 않는다.
- 용의 기운은 해석 시점의 내 손패에서 용족 하수인을 찾는다. 플레이한 개체는 손에서 제거된 뒤 판정한다. 공명과 연속 공명은 턴 시작 스냅샷으로 관리하며 성공적인 손패 직접 사용만 기록한다. 기존 완전 회복 연산을 재사용했다.
- 보상의 길의 순차 진행, UI, 보상 경계와 마이그레이션은 [보상의 길 체크포인트](reward-road.md)에 기록했다. 제1확장팩 153종의 보상 목록은 실제 T1100 설계의 ID와 이름이다. 전투 카탈로그에 전부 구현되기 전에는 XP를 보존하면서 잠금 표시한다.

## 남은 작업

실행 카드 596종의 변환과 카드별 판정 검증이 필요하다. 기본 123종, 오리지널 249종, 제1확장팩 153종 및 비수집 71종이 남았다. 다음 엔진 작업은 돌파와 최초 전개부터 시작해 공격 가능 상태, 원본 개체 이력, 사망 기록과 부활을 차례로 지원한다. 키워드 상태 정보창, 완성 카드 카탈로그와 세트별 필터, 새 시각 자산, 신규 카드풀 AI 학습·재개 및 성능, PWA 업데이트와 출시 후보는 미완료다.

완료한 카드부터 설계 파일에서 명세를 대조하고 `compiled-basic.json` 또는 세트에 대응하는 실행 데이터를 채운다. 기존 `createCatalog`가 참조·효과·카드 스키마를 검증한다. 실제 플레이 경로에서 확인한 뒤 단계별로 커밋한다. 모든 카드가 검증되기 전에는 `data/cards/active.json`을 그대로 둔다. 실제 통합과 배포는 확인 후 진행한다.

## 재개 명령

```bash
npm run typecheck
npm run verify:release-baseline
node --test packages/engine/test/t1100-effects.test.ts test/t1100-design.test.mjs test/quest-settlement.test.mjs
npm run build
npm run build:solo-app
npm test
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium node --test --test-name-pattern='reward routes|previously saved card rewards|saved match awards|legacy reward progress' apps/client/test/integrated-ui-browser.test.mjs
```

## 검증 결과

Node.js 24에서 타입 검사, 웹 빌드, 오프라인·PWA 빌드, 전체 회귀 1,008개, 설계·퀘스트 검사 9개를 통과했다. 릴리스 데이터 검사에서 카드 정의 437종과 AI 챔피언 2개, 승인 체크섬 5개가 일치했다. 동일 v0.338.0 카탈로그로 189개 시드 덱과 9개 시드 경기를 비교했으며, 덱 목록과 경기의 행동·승자 지문이 각각 일치했다.

Chromium 검증은 데스크톱·태블릿·휴대전화 크기의 기존 카드북, 오디오 및 세이브, 보상 확인, 완료·잠금 경로 열람, 전설 묶음 카드 목록과 IndexedDB 마이그레이션 백업을 포함해 5개를 통과했다. 전체 실제 T1100 카드풀이나 운영 Supabase에서의 검증으로 집계하지 않았다.
