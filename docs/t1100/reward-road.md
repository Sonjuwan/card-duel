# T1100 보상의 길 통합 체크포인트

기준 릴리스는 v0.338.0 `549925d46d32659589f25e1897c5445997e93ee1`이다. 작업 브랜치는 `feature/runehall-sequential-rewards`다. 별도 AI 연구 브랜치 `ai-research-foundation`의 `a8d303e`와 이전 확장 브랜치 `expansion/01-naxx-gvg`의 `ce2057b`는 독립 상태로 보존했다.

## 지급과 열람

- 기존 전투 카탈로그에서 기본 133종을 지급하고 오리지널 249종은 24,900 XP에 해금한다. 소유 ID는 기본·일반·희귀·영웅 2장, 전설 1장으로 적용되는 기존 덱 복제 수 규칙을 사용한다.
- 제1확장팩 153종의 미리보기는 T1100 설계에서 추출했다. 보상 데이터는 카드 ID, 이름, 직업, 등급과 세트만 포함한다. 전투 카탈로그가 완성된 시점에 153종을 모두 제공하면 해당 카드들이 지급 대상이 된다. 일부만 로드하면 성장 구성 검증에서 오류가 발생한다. 대기 중에도 이월 XP는 15,300까지 보존한다.
- 새 계정은 40,200 XP로 두 경로를 완료한다. 이후 XP는 `reservedXp`에 분리한다. 후속 경로가 추가되면 새로 획득한 XP부터 배정하고, 이전에 분리한 XP를 적용할지는 별도 결정한다.
- 공용 전설 그룹은 설계상 빠른 전개, 자원 및 수비, 대형 하수인 지원과 종족 분산을 고려해 편성했다. 자기대전으로 조합의 균형을 검증하는 작업은 남아 있다.
- 랭크 대전 XP 공식과 승급 XP 기준은 유지한다. 10판 직업 퀘스트는 솔로 카탈로그의 확정 값인 600 XP를 온라인의 기존 순환 판정에도 적용한다. 솔로의 쉬움·보통·어려움과 슬롯 규칙은 기존 정의를 사용한다.

## 마이그레이션 및 백업

순차 저장 형식은 `rewardRoad.schema=2`이다. 수명 동안 얻은 XP를 한 번만 순차 경로에 대입한다. 예전의 경로별 XP가 수명 XP와 다르면 징수나 재지급에 사용하지 않고 당시 경로별 XP와 선택 기록을 `migration`에 보존한다. 이미 해금한 카드는 보유 목록에 남기며, 당시 보유량이 모든 카드를 포함하는데 XP가 새 기준보다 낮으면 해당 완료 경로에 한해 부족분을 `legacyCompletionXp`로 기록한다. 이 보정은 다른 경로로 이월되지 않는다. 부분 보유 경로는 새 XP 이정표를 그대로 따르고, 묶음에서 이미 보유한 카드는 다시 지급하지 않는다.

- 오프라인 IndexedDB의 `growth` 저장소에 첫 변경 전 레코드를 `before-sequential-rewards` 키로 같은 트랜잭션에 보관한다. 이전 버전에서 복구할 때 새 진행분을 별도 백업하고, 해당 슬롯의 보관 레코드를 사용한다. 일반 성장 백업의 복원은 기존의 신규 슬롯 검사와 진행 중 경기 보호를 사용한다.
- 서버 롤아웃 전에는 SQLite 데이터베이스를 `npm run account:backup -- --output <새 경로>`로 백업한 뒤 `--verify`로 검사한다. Supabase는 제공자의 데이터베이스 백업과 복원 절차를 사용한다. 실제 운영 데이터에 이 작업을 실행하지 않았다.
- 카드 카탈로그 해시 기반의 경기 세이브 확인과 기존 경기 원장 중복 방지를 유지한다.

## 검증

```bash
npm run typecheck
npm run verify:release-baseline
npm run build:solo-app
npm test
node --test test/quest-settlement.test.mjs
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium node --test --test-name-pattern='reward routes|previously saved card rewards|saved match awards' apps/client/test/integrated-ui-browser.test.mjs
```

전체 535종을 제공한 테스트 카탈로그로 모든 XP 경계와 자동 전환·이월·중복 방지를 검증했다. 테스트의 확장 카드 정의는 보상 검증에만 사용된다. 실제 전투의 T1100 전체 카드 구현과 검증은 다음 체크포인트에서 이어간다.
