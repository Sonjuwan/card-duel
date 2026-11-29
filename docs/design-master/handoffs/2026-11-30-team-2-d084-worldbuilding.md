# T002 · D084 세계관 설정표와 카드·스테이지 인계

## 승인과 확인 기준

- 정본은 [D084 승인 당시 설정 DB](https://github.com/Sonjuwan/card-duel/blob/ecc9c1d80b3c12b391935f5fe6198667d778a8c9/docs/design-master/cards/d084-worldbuilding.json)와 [결정 기록](../DECISIONS.md)이다. 승인 커밋은 [`ecc9c1d`](https://github.com/Sonjuwan/card-duel/commit/ecc9c1d80b3c12b391935f5fe6198667d778a8c9)이다.
- 지시는 [제1회 통합 명령](../orders/2026-11-30-round-01.md)의 2번이다. 실제 참조는 공개 플레이테스트 v0.361.1의 [소스 `fc367b5`](https://github.com/Sonjuwan/card-duel/commit/fc367b5e494bd13784947787084a1d87513a0356)와 활성 카드 v0.31.0을 대조했다. 기획 근거를 대조한 기준 커밋은 `a1cb6ba`이다.

## 9직업 대표 조직과 표식

지역의 인물은 현행 모험 위치를 확인할 때 사용하는 참조다. 카드별 소속은 D071의 기준과 별도 승인 근거를 확인하고 적용한다.

| 직업 ID | 승인 조직과 역할 | 승인 표식 | 현행 지역 ID | 모험 참조 |
|---|---|---|---|---|
| 전사 `warrior` | 변경 수비대 · 요새 수비·신병 훈련 | 소속 교관 어깨 갑옷의 성벽 방패 문양 | 5지역 변경 요새 `adv_base_s05` | 변경사령관 브란트 `adv_s05_boss` |
| 주술사 `shaman` | 원소 수호회 · 원소의 균형과 의식 | 소속 술사 허리끈의 둥근 돌 인장 | 11지역 원소의 성소 `adv_base_s11` | 폭풍정령 카이론 `adv_s11_boss` |
| 도적 `rogue` | 왕도 잠행단 · 시장과 지붕길의 정찰·잠입 | 소속 요원 옷깃의 검은 깃 장식 | 7지역 왕도의 길드 `adv_base_s07` | 검은손의 네라 `adv_s07_boss` |
| 성기사 `paladin` | 왕실 기사단 · 왕궁 호위와 보호 | 소속 기사 또는 전용 장비의 왕관 문양 | 9지역 황금 왕궁 `adv_base_s09` | 기사단장 아르델 `adv_s09_boss` |
| 사냥꾼 `hunter` | 은빛 순찰대 · 숲길 순찰 | 소속 순찰자 활 손잡이의 은빛 가죽 띠 | 2지역 은빛 늑대의 숲 `adv_base_s02` | 늑대왕 실반 `adv_s02_boss` |
| 드루이드 `druid` | 고목 수호단 · 고목과 생명력 돌봄 | 소속 숲지기 망토의 도토리 브로치 | 4지역 속삭이는 숲 `adv_base_s04` | 숲지기 오르벤 `adv_s04_boss` |
| 흑마법사 `warlock` | 봉인 연구회 · 계약·봉인 연구 | 소속 연구복의 끊어진 고리 인장 | 10지역 금지된 유적 `adv_base_s10` | 금단의 연구자 벨로스 `adv_s10_boss` |
| 마법사 `mage` | 왕립 마법학교 · 주문 교육·결계 실험 | 소속 결계술사 옷깃의 마름모 수정 배지 | 8지역 왕립 마법학교 `adv_base_s08` | 마도교수 메르빈 `adv_s08_boss` |
| 사제 `priest` | 황금 성당 · 치유·추모·성소 돌봄 | 소속 성직자 목걸이의 작은 금빛 원판 | 9지역 황금 왕궁 `adv_base_s09` | 황금 성당 소지역 · 9지역 `adv_base_s09` |

## 승인된 카드 설정 10건

| 카드 ID | 현재 표시명 | D084 승인 설정 | 실제 해금 참조 |
|---|---|---|---|
| `sword_of_justice` | 정의의 칼날 | 아르델이 신병 지휘에 쓰는 검 | 11지역 · 전체 204번 |
| `ancient_of_war` | 산림의 용 | 삽화의 주 서식지는 숲 | 11지역 · 전체 206번 |
| `weapon_upgrade` | 강화! | 범용 소재 유지 | 9지역 · 전체 159번 |
| `ancestor_spirit` | 고대의 영혼 | 범용 소재 유지 | 9지역 · 전체 160번 |
| `ambush_dagger` | 전멸의 비수 | 범용 소재 유지 | 6지역 · 전체 113번 |
| `hunter_bow` | 독수리뿔 장궁 | 범용 소재 유지 | 6지역 · 전체 99번 |
| `forest_soul` | 숲의 영혼 | 범용 소재 유지 | 4지역 · 전체 68번 |
| `bane_of_doom` | 파멸의 저주 | 범용 소재 유지 | 10지역 · 전체 194번 |
| `spellbender` | 주문왜곡사 | 범용 소재 유지 | 11지역 · 전체 208번 |
| `shadowform` | 어둠의 형상 | 범용 소재 유지 | 10지역 · 전체 184번 |

정의의 칼날 `sword_of_justice`의 사용자는 기사단장 아르델이다. 캠페인에서는 지역 `adv_base_s09`의 `boss.deck_id` 값 `adv_s09_boss`로 참조한다. **서사는 9지역 황금 왕궁**, **카드 보상은 11지역 원소의 성소 `adv_base_s11`, 전체 해금 순번 204**다. 삽화에 **왕관 문양 하나**, 플레이버에는 “아르델은 첫 검을 뽑는 신병 앞에서 이 칼을 들었다.”를 쓴다. 현행 아르델 덱에는 왕국의 축복 `adv_base_s09_c18`이 들어 있다.

## 인계와 검증

- **3번 카드 작업**은 위 10개 ID를 검토표에 연결한다. 새 표시명 8장과 카드별 별도 소속 제안은 후속 검토로 이어간다. D085의 문구 검증·적용 여부는 각 카드의 전투 판정 근거로 관리한다.
- **5번 스테이지 작업**은 9지역 인물과 11지역 보상 링크를 각각 보존하고, D082에 따라 기본판 카드 변경안 확정 후 스테이지 작업을 이어간다.
- **정적 대조 결과**는 9직업과 지역 참조 9건, 중복 없는 카드 ID 10건, 아르델의 보스 참조 및 정의의 칼날 보상 참조 정상이다. `ancient_of_war`의 실제 종족은 용족이다. 아르델과 검의 관계는 승인된 서사 설정이다. 공개 v0.361.1에서 아르델의 덱이나 카드 배포를 검증한 범위는 위 소스 대조다.

[활성 카드](https://github.com/Sonjuwan/card-duel/blob/fc367b5e494bd13784947787084a1d87513a0356/data/cards/v0.31.0.json) · [캠페인](https://github.com/Sonjuwan/card-duel/blob/fc367b5e494bd13784947787084a1d87513a0356/data/designs/dawn-crossroads/01-campaign.json) · [모험 전용 카드](https://github.com/Sonjuwan/card-duel/blob/fc367b5e494bd13784947787084a1d87513a0356/data/designs/dawn-crossroads/02-ai-exclusive-cards.json) · [보스 덱](https://github.com/Sonjuwan/card-duel/blob/fc367b5e494bd13784947787084a1d87513a0356/data/designs/dawn-crossroads/03-adventure-deck-seeds.json)
