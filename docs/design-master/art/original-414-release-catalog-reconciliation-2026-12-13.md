# D495 · D489 카드풀과 기존 원화 조사 대조 (2026-12-13)

기준 배포 소스: `release/v0.412.0` / `a234a6ab6cf408a3edeaf3803b780555dcca0a4e`, 카드 카탈로그 `data/cards/v0.41.0.json`.

기존 원화 파일명 조사표는 대상 414개 중 403개에서 동일 파일명을 찾았고 11개는 찾지 못했다. 대조 결과 11개 ID는 모두 D489에서 승인한 신규 기본 카드이며, v0.41.0 카드 카탈로그에는 아직 없다. 따라서 현재 11개는 이미 존재하는 카드의 원화가 누락됐다고 판정할 수 없다. 카드 카탈로그 반영 뒤 원화 파일, 활성 카드-이미지 연결, 픽셀·구도를 다시 확인한다.

## 구분

- 403개 파일명 일치: 파일명만 확인. 실제 카드 ID 매핑과 그림 적합성은 미확인.
- 11개 D489 신규 ID: 현행 정식 카드 데이터 미수록. 출시 원화 누락이 아니라 카드 적용 의존 항목.
- 픽셀·구도·PC/모바일 카드 프레임 검증: 아직 수행하지 않음.

누락 ID: `wr1_apprentice_scrivener` (견습 필경사), `wr1_hillside_goat` (비탈길 산양), `wr1_logbridge_sentry` (외나무다리 초병), `wr1_march_standard_bearer` (행군 기수), `wr1_pasture_herder` (방목지 목동), `wr1_woodtrail_banner_bearer` (숲길 깃발수), `wr1_charcoal_kiln_warden` (숯가마 파수병), `wr1_ledge_matriarch` (바위턱 어미산양), `wr1_chainbridge_gatekeeper` (사슬교 문지기), `wr1_avalanche_waker` (눈사태를 깨운 거인), `wr1_ferryway_rescue_ship` (나루길 구원선).

[기존 파일명 조사표](original-414-existing-art-release-audit-2026-12-13.json) · [D489 카드 승인](../cards/d489-neutral-card-patch.json) · [정식 카탈로그](https://github.com/Sonjuwan/card-duel/blob/a234a6ab6cf408a3edeaf3803b780555dcca0a4e/data/cards/v0.41.0.json)
